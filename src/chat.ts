import type { Me } from "./roommates.ts";

/**
 * Chat: a roommate group's group chat, with messages and apartments shared from the map. Messages are stored in Firestore at groups/{id}/messages, and
 * when each person last read each chat at users/{uid}/chatReads/{chat key}, for unread counts
 * (firestore.rules checks who may do what).
 */
export interface ChatMessage {
  id: string;
  senderUid: string;
  senderUsername: string;
  text: string;
  /** When the server got it, in milliseconds (an estimate while it's still being sent). */
  sentAt: number;
  /** Still on its way to the server. */
  pending?: boolean;
  /** An apartment shared from the map, shown as a card (its text is empty). */
  apartment?: SharedApartment;
}

/** An apartment as it's shared in a chat: enough to show it and find it on the map. */
export interface SharedApartment {
  id: string;
  name: string;
  address: string;
}

/** Which chat: for now, a roommate group's. */
export interface ChatRef {
  kind: "group";
  id: string;
}

/** What the Chat tab needs from the database (src/chatService.ts, or a stand-in in tests). */
export interface ChatServices {
  /** Keeps a live view of a chat's latest messages, oldest first; returns a function that stops watching. */
  watchMessages(chat: ChatRef, onChange: (messages: ChatMessage[]) => void, onError: (error: unknown) => void): () => void;
  send(chat: ChatRef, me: Me, text: string): Promise<void>;
  shareApartment(chat: ChatRef, me: Me, apartment: SharedApartment): Promise<void>;
  deleteMessage(chat: ChatRef, messageId: string): Promise<void>;
  /** Keeps a live view of when the person last read each chat, by chat key. */
  watchReads(uid: string, onChange: (reads: Record<string, number>) => void, onError: (error: unknown) => void): () => void;
  markRead(uid: string, chatKey: string, readAt: number): Promise<void>;
}

/** Long enough for a real message, short enough to keep the chat readable. */
export const MAX_MESSAGE_LENGTH = 1000;

export function validateMessage(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) {
    return "Type a message first.";
  }
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    return `Messages can be at most ${MAX_MESSAGE_LENGTH} characters.`;
  }
  return null;
}

/** Other people's messages since the person last read the chat (all of them if they never have). */
export function unreadCount(messages: ChatMessage[], readAt: number | undefined, myUid: string): number {
  return messages.filter((message) => message.senderUid !== myUid && (readAt === undefined || message.sentAt > readAt)).length;
}

const clock = (time: Date) => time.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const startOfDay = (time: Date) => new Date(time.getFullYear(), time.getMonth(), time.getDate()).getTime();

/** "3:05 PM" today, "Yesterday 9:30 AM", "Nov 3, 3:05 PM" this year, "Nov 3, 2025, 3:05 PM" before. */
export function messageTime(sentAt: number, now: number): string {
  const sent = new Date(sentAt);
  const today = startOfDay(new Date(now));
  const day = startOfDay(sent);
  if (day === today) {
    return clock(sent);
  }
  if (day === new Date(today).setDate(new Date(today).getDate() - 1)) {
    return `Yesterday ${clock(sent)}`;
  }
  const date = sent.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(sent.getFullYear() === new Date(now).getFullYear() ? {} : { year: "numeric" }),
  });
  return `${date}, ${clock(sent)}`;
}

/** The chat list's line under a chat's name: "alex: see you at 5", or "You: ok". */
export function messagePreview(latest: ChatMessage | undefined, myUid: string): string {
  if (!latest) {
    return "No messages yet";
  }
  const who = latest.senderUid === myUid ? "You" : latest.senderUsername;
  return latest.apartment ? `${who} shared ${latest.apartment.name}` : `${who}: ${latest.text}`;
}

/** The chat's name for remembering when it was last read: "group_{group id}". */
export function chatKey(chat: ChatRef): string {
  return `${chat.kind}_${chat.id}`;
}
