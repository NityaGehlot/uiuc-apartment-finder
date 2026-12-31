import { isTooLong } from "./characters.ts";
import type { Me } from "./roommates.ts";

/**
 * Chat: a roommate group's group chat, and one-on-one chats with anyone by username, with messages
 * and apartments shared from the map. Messages are stored in Firestore at groups/{id}/messages and
 * directChats/{id}/messages, and when each person last read each chat at
 * users/{uid}/chatReads/{chat key}, for unread counts (firestore.rules checks who may do what).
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
  /** The message this one replies to, as it was quoted when the reply was sent. */
  replyTo?: ReplyQuote;
}

/** A reply's quote of the original: kept with the reply, so it still shows if the original is deleted. */
export interface ReplyQuote {
  id: string;
  senderUsername: string;
  /** The start of the original message, or the shared apartment's name. */
  preview: string;
}

/** How much of the original a reply quotes. */
export const QUOTE_LENGTH = 80;
/** What's left when cutting text in the middle of an emoji; it can't be saved as text. */
const HALF_AN_EMOJI = /[\uD800-\uDBFF]$/;

export function replyQuote(original: ChatMessage): ReplyQuote {
  return {
    id: original.id,
    senderUsername: original.senderUsername,
    preview: original.apartment ? original.apartment.name : original.text.slice(0, QUOTE_LENGTH).replace(HALF_AN_EMOJI, ""),
  };
}

/** An apartment as it's shared in a chat: enough to show it and find it on the map. */
export interface SharedApartment {
  id: string;
  name: string;
  address: string;
}

/** Which chat: a roommate group's, or a one-on-one chat. */
export interface ChatRef {
  kind: "group" | "direct";
  id: string;
}

/** A private chat between two people, stored at directChats/{id}. */
export interface DirectChat {
  /** The two account ids in order, joined with "_" (directChatId), so each pair has one chat. */
  id: string;
  memberUids: [string, string];
  /** Each person's username, by account id. */
  members: Record<string, string>;
  createdAt: number;
}

/** What the Chat tab needs from the database (src/chatService.ts, or a stand-in in tests). */
export interface ChatServices {
  /** Keeps a live view of a chat's latest messages, oldest first; returns a function that stops watching. */
  watchMessages(chat: ChatRef, onChange: (messages: ChatMessage[]) => void, onError: (error: unknown) => void): () => void;
  /** Sends a message, quoting the one it replies to if any. */
  send(chat: ChatRef, me: Me, text: string, replyTo?: ReplyQuote): Promise<void>;
  shareApartment(chat: ChatRef, me: Me, apartment: SharedApartment): Promise<void>;
  deleteMessage(chat: ChatRef, messageId: string): Promise<void>;
  /** Keeps a live view of the person's one-on-one chats. */
  watchMyDirectChats(uid: string, onChange: (chats: DirectChat[]) => void, onError: (error: unknown) => void): () => void;
  /** Opens the one-on-one chat with whoever has this username, starting it if it's new. */
  startDirectChat(me: Me, username: string): Promise<DirectChat | "no-such-user">;
  /** Corrects the spelling of the person's own name in a one-on-one chat someone else started (it was as they typed it). */
  useMyExactName(chat: DirectChat, me: Me): Promise<void>;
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
  if (isTooLong(trimmed, MAX_MESSAGE_LENGTH)) {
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

/** One chat per pair of people, whoever starts it: their account ids in order, joined with "_". */
export function directChatId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join("_");
}

const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

/** Explains why a username can't start a chat, before looking it up, or null when it's worth trying. */
export function directChatProblem(typed: string, myUsername: string): string | null {
  const username = typed.trim();
  if (!username) {
    return "Type a username.";
  }
  if (!USERNAME_PATTERN.test(username)) {
    return "Usernames are 3–20 letters, numbers, or underscores.";
  }
  if (username.toLowerCase() === myUsername.toLowerCase()) {
    return "That's you!";
  }
  return null;
}
