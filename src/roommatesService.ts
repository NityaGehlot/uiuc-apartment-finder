import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  FieldPath,
  type Firestore,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { usernameKey, wasRefused } from "./accounts.ts";
import { holdUntilSaved } from "./confirmedDocs.ts";
import { type GroupInvite, type RoommateGroup, type RoommatesServices, type ShortlistItem, shortlistDocId } from "./roommates.ts";

/**
 * Roommate groups in Firestore: groups/{id} holds the name, members, and who's invited; an invite
 * waits in the invited person's users/{uid}/invites/{group id}. firestore.rules allows only these
 * changes, made by the right people. The app passes its Firebase database; the emulator tests pass a
 * local one.
 */
function toGroup(id: string, data: Omit<RoommateGroup, "id">): RoommateGroup {
  // Only names: a broken invite list saved by someone skipping the app mustn't break the tab.
  const invited = Object.entries(data.invited ?? {}).filter(([, username]) => typeof username === "string");
  return { ...data, id, invited: Object.fromEntries(invited) };
}

export function createRoommatesService(database: Firestore): RoommatesServices {
  const groups = collection(database, "groups");
  const inviteDoc = (uid: string, groupId: string) => doc(database, "users", uid, "invites", groupId);
  const shortlist = (groupId: string) => collection(database, "groups", groupId, "shortlist");

  /** A new secret for a group's invite link: Firebase's own random ids, 20 letters and numbers. */
  const newLinkCode = () => doc(groups).id;

  async function getGroup(groupId: string): Promise<RoommateGroup | null> {
    const snapshot = await getDoc(doc(groups, groupId));
    const group = snapshot.exists() ? toGroup(snapshot.id, snapshot.data() as Omit<RoommateGroup, "id">) : null;
    // One everyone has left is kept empty so its id can't be reused, but it's gone as far as anyone can tell.
    return group && group.memberUids.length > 0 ? group : null;
  }

  return {
    watchMyGroup(uid, onChange, onError) {
      const savedOnly = holdUntilSaved();
      // One group per person, so the first is the only one.
      return onSnapshot(
        query(groups, where("memberUids", "array-contains", uid)),
        { includeMetadataChanges: true },
        (snapshot) => {
          const first = savedOnly(snapshot)[0];
          onChange(first ? toGroup(first.id, first.data() as Omit<RoommateGroup, "id">) : null);
        },
        onError,
      );
    },

    watchMyInvites(uid, onChange, onError) {
      return onSnapshot(
        collection(database, "users", uid, "invites"),
        (snapshot) => onChange(snapshot.docs.map((invite) => ({ ...(invite.data() as Omit<GroupInvite, "groupId">), groupId: invite.id }))),
        onError,
      );
    },

    async openLink({ groupId, code }, uid) {
      if (code) {
        try {
          await setDoc(doc(database, "users", uid, "openedLinks", groupId), { code });
        } catch (error) {
          // An out-of-date code; someone already in the group or invited can still see it.
          if (!wasRefused(error)) {
            throw error;
          }
        }
      }
      return getGroup(groupId);
    },

    getGroup,

    async createGroup(me, name) {
      // firestore.rules explains the "g2".
      await setDoc(doc(groups, `g2${doc(groups).id}`), { name: name.trim(), ownerUid: me.uid, memberUids: [me.uid], members: { [me.uid]: me.username }, invited: {}, createdAt: Date.now(), linkCode: newLinkCode() });
    },

    async joinGroup(group, me) {
      const batch = writeBatch(database);
      batch.update(doc(groups, group.id), {
        memberUids: arrayUnion(me.uid),
        [`members.${me.uid}`]: me.username,
        [`invited.${me.uid}`]: deleteField(),
        // Back with a new invite after being removed.
        ...(group.removed?.includes(me.uid) ? { removed: arrayRemove(me.uid) } : {}),
      });
      batch.delete(inviteDoc(me.uid, group.id));
      await batch.commit();
    },

    async leaveGroup(group, uid) {
      const others = group.memberUids.filter((member) => member !== uid);
      await writeBatch(database)
        .update(doc(groups, group.id), {
          memberUids: arrayRemove(uid),
          [`members.${uid}`]: deleteField(),
          // The owner leaving hands the group to whoever has been in it longest.
          ownerUid: group.ownerUid === uid && others.length > 0 ? others[0] : group.ownerUid,
        })
        .commit();
    },

    async removeMember(group, uid) {
      await updateDoc(doc(groups, group.id), { memberUids: arrayRemove(uid), [`members.${uid}`]: deleteField(), removed: arrayUnion(uid), linkCode: newLinkCode() });
    },

    async renewLink(group) {
      await updateDoc(doc(groups, group.id), { linkCode: newLinkCode() });
    },

    async sendInvite(group, me, username) {
      const found = await getDoc(doc(database, "usernames", usernameKey(username)));
      if (!found.exists()) {
        return "no-such-user";
      }
      const uid = (found.data() as { uid: string }).uid;
      const batch = writeBatch(database);
      batch.set(inviteDoc(uid, group.id), { groupName: group.name, fromUsername: me.username, sentAt: Date.now() });
      batch.update(doc(groups, group.id), { [`invited.${uid}`]: username.trim() });
      await batch.commit();
      return "sent";
    },

    async cancelInvite(group, uid) {
      const batch = writeBatch(database);
      batch.delete(inviteDoc(uid, group.id));
      // A path, so it works even for a made-up id with a period in it.
      batch.update(doc(groups, group.id), new FieldPath("invited", uid), deleteField());
      await batch.commit();
    },

    async declineInvite(uid, invite) {
      await deleteDoc(inviteDoc(uid, invite.groupId));
      try {
        await writeBatch(database)
          .update(doc(groups, invite.groupId), { [`invited.${uid}`]: deleteField() })
          .commit();
      } catch {
        // The group may be gone; the invite itself is already removed, which is what matters.
      }
    },

    watchShortlist(groupId, onChange, onError) {
      return onSnapshot(
        shortlist(groupId),
        // Apartments with an Undo still open are hidden from everyone.
        (snapshot) =>
          onChange(
            snapshot.docs
              // One saved under the wrong id, by someone skipping the app, couldn't be voted on or removed.
              .filter((item) => item.id === shortlistDocId((item.data() as ShortlistItem).buildingId))
              .map((item) => item.data() as ShortlistItem)
              .filter((item) => item.removedAt === undefined),
          ),
        onError,
      );
    },

    async addToShortlist(group, me, apartment) {
      const item: ShortlistItem = {
        buildingId: apartment.id,
        name: apartment.name,
        address: apartment.address,
        addedBy: me.uid,
        addedByUsername: me.username,
        addedAt: Date.now(),
        votes: {},
      };
      await setDoc(doc(shortlist(group.id), shortlistDocId(apartment.id)), item);
    },

    async vote(group, buildingId, uid, vote) {
      await updateDoc(doc(shortlist(group.id), shortlistDocId(buildingId)), { [`votes.${uid}`]: vote === 0 ? deleteField() : vote });
    },

    async removeFromShortlist(group, buildingId, uid) {
      const removedAt = Date.now();
      await updateDoc(doc(shortlist(group.id), shortlistDocId(buildingId)), { removedBy: uid, removedAt });
      return removedAt;
    },

    async undoRemove(group, buildingId) {
      await updateDoc(doc(shortlist(group.id), shortlistDocId(buildingId)), { removedBy: deleteField(), removedAt: deleteField() });
    },

    async finishRemoving(group, buildingId, removedAt) {
      const item = doc(shortlist(group.id), shortlistDocId(buildingId));
      // Only if it's still hidden from this removal: someone may have added it back in the meantime.
      await runTransaction(database, async (transaction) => {
        const latest = await transaction.get(item);
        if (latest.exists() && (latest.data() as ShortlistItem).removedAt === removedAt) {
          transaction.delete(item);
        }
      });
    },
  };
}
