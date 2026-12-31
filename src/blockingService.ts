import { collection, deleteDoc, doc, type Firestore, getDoc, onSnapshot, setDoc } from "firebase/firestore";
import { usernameKey } from "./accounts.ts";
import type { BlockedPerson, BlockingServices } from "./blockList.ts";

/**
 * Who someone has blocked, at users/{uid}/blocked/{the blocked person's uid}. Only they can see it;
 * firestore.rules reads it to refuse messages, new chats, and invites from anyone on it.
 */
export function createBlockingService(database: Firestore): BlockingServices {
  const blocked = (uid: string) => collection(database, "users", uid, "blocked");

  return {
    watchBlocked(uid, onChange, onError) {
      return onSnapshot(
        blocked(uid),
        (snapshot) => onChange(snapshot.docs.map((each): BlockedPerson => ({ uid: each.id, username: (each.data() as { username: string }).username }))),
        onError,
      );
    },

    async block(uid, person) {
      const blockedUid = person.uid ?? ((await getDoc(doc(database, "usernames", usernameKey(person.username)))).data() as { uid: string }).uid;
      await setDoc(doc(blocked(uid), blockedUid), { username: person.username, blockedAt: Date.now() });
    },

    async unblock(uid, blockedUid) {
      await deleteDoc(doc(blocked(uid), blockedUid));
    },
  };
}
