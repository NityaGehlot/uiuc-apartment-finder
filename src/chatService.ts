import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  type Firestore,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type Timestamp,
} from "firebase/firestore";
import type { ChatMessage, ChatRef, ChatServices } from "./chat.ts";

/** Enough history to scroll back through, without loading a whole semester of messages. */
const MESSAGES_SHOWN = 200;

/**
 * Chats in Firestore: a group's messages at groups/{id}/messages, each sent with the server's time so
 * no one can fake one, and when each person last read each chat at users/{uid}/chatReads/{chat key}.
 * The app passes its Firebase database; the emulator tests pass a local one.
 */
export function createChatService(database: Firestore): ChatServices {
  const messages = (chat: ChatRef) => collection(database, "groups", chat.id, "messages");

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
              };
            }),
          ),
        onError,
      );
    },

    async send(chat, me, text) {
      await addDoc(messages(chat), { senderUid: me.uid, senderUsername: me.username, text: text.trim(), sentAt: serverTimestamp() });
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

    async markRead(uid, chatKey, readAt) {
      await setDoc(doc(database, "users", uid, "chatReads", chatKey), { readAt });
    },
  };
}
