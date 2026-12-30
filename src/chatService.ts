import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  type Firestore,
  getDoc,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { usernameKey } from "./accounts.ts";
import { type ChatMessage, type ChatRef, type ChatServices, type DirectChat, directChatId } from "./chat.ts";
import { holdUntilSaved } from "./confirmedDocs.ts";

/** Enough history to scroll back through, without loading a whole semester of messages. */
const MESSAGES_SHOWN = 200;

/**
 * Chats in Firestore: a group's messages at groups/{id}/messages, each sent with the server's time so
 * no one can fake one, and when each person last read each chat at users/{uid}/chatReads/{chat key}.
 * The app passes its Firebase database; the emulator tests pass a local one.
 */
export function createChatService(database: Firestore): ChatServices {
  // A group chat's messages live in its group; a one-on-one chat's in directChats/{id}.
  const messages = (chat: ChatRef) => collection(database, chat.kind === "group" ? "groups" : "directChats", chat.id, "messages");
  const directChats = collection(database, "directChats");

  return {
    watchMessages(chat, onChange, onError) {
      return onSnapshot(
        query(messages(chat), orderBy("sentAt"), limitToLast(MESSAGES_SHOWN)),
        (snapshot) =>
          onChange(
            snapshot.docs.map((message) => {
              // A message still being sent has no server time yet, so this estimates it.
              const data = message.data({ serverTimestamps: "estimate" }) as Omit<ChatMessage, "id" | "sentAt"> & { sentAt: Timestamp };
              return {
                id: message.id,
                senderUid: data.senderUid,
                senderUsername: data.senderUsername,
                text: data.text,
                sentAt: data.sentAt.toMillis(),
                pending: message.metadata.hasPendingWrites,
                ...(data.apartment ? { apartment: data.apartment } : {}),
                ...(data.replyTo ? { replyTo: data.replyTo } : {}),
              };
            }),
          ),
        onError,
      );
    },

    async send(chat, me, text, replyTo) {
      await addDoc(messages(chat), {
        senderUid: me.uid,
        senderUsername: me.username,
        text: text.trim(),
        ...(replyTo ? { replyTo: { id: replyTo.id, senderUsername: replyTo.senderUsername, preview: replyTo.preview } } : {}),
        sentAt: serverTimestamp(),
      });
    },

    async shareApartment(chat, me, apartment) {
      await addDoc(messages(chat), {
        senderUid: me.uid,
        senderUsername: me.username,
        text: "",
        apartment: { id: apartment.id, name: apartment.name, address: apartment.address },
        sentAt: serverTimestamp(),
      });
    },

    async deleteMessage(chat, messageId) {
      await deleteDoc(doc(messages(chat), messageId));
    },

    watchReads(uid, onChange, onError) {
      return onSnapshot(
        collection(database, "users", uid, "chatReads"),
        (snapshot) => onChange(Object.fromEntries(snapshot.docs.map((read) => [read.id, (read.data() as { readAt: number }).readAt]))),
        onError,
      );
    },

    watchMyDirectChats(uid, onChange, onError) {
      const savedOnly = holdUntilSaved();
      return onSnapshot(
        query(directChats, where("memberUids", "array-contains", uid)),
        { includeMetadataChanges: true },
        (snapshot) => onChange(savedOnly(snapshot).map((chat) => ({ ...(chat.data() as Omit<DirectChat, "id">), id: chat.id }))),
        onError,
      );
    },

    async startDirectChat(me, username) {
      const found = await getDoc(doc(database, "usernames", usernameKey(username)));
      if (!found.exists()) {
        return "no-such-user";
      }
      const otherUid = (found.data() as { uid: string }).uid;
      const id = directChatId(me.uid, otherUid);
      const existing = await getDoc(doc(directChats, id));
      if (existing.exists()) {
        return { ...(existing.data() as Omit<DirectChat, "id">), id };
      }
      // The other person's name as typed; their own app corrects its spelling when they open the chat.
      const chat: Omit<DirectChat, "id"> = {
        memberUids: [me.uid, otherUid].sort() as [string, string],
        members: { [me.uid]: me.username, [otherUid]: username.trim() },
        createdAt: Date.now(),
      };
      await setDoc(doc(directChats, id), chat);
      return { ...chat, id };
    },

    async useMyExactName(chat, me) {
      await updateDoc(doc(directChats, chat.id), { [`members.${me.uid}`]: me.username });
    },

    async markRead(uid, chatKey, readAt) {
      await setDoc(doc(database, "users", uid, "chatReads", chatKey), { readAt });
    },
  };
}
