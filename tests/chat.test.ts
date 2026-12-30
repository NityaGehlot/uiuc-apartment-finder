import { describe, expect, it } from "vitest";
import { type ChatMessage, chatKey, directChatId, MAX_MESSAGE_LENGTH, messagePreview, messageTime, replyQuote, unreadCount, validateMessage } from "../src/chat.ts";

const message = (senderUid: string, sentAt: number, text = "hi"): ChatMessage => ({
  id: `m${sentAt}`,
  senderUid,
  senderUsername: senderUid === "u1" ? "Nitya" : "alex",
  text,
  sentAt,
});

describe("validateMessage", () => {
  it("needs some text, and not too much", () => {
    expect(validateMessage("   ")).toBe("Type a message first.");
    expect(validateMessage("x".repeat(MAX_MESSAGE_LENGTH + 1))).toBe(`Messages can be at most ${MAX_MESSAGE_LENGTH} characters.`);
    expect(validateMessage(" hi ")).toBeNull();
  });
});

describe("unreadCount", () => {
  const messages = [message("u2", 10), message("u1", 20), message("u2", 30), message("u2", 40)];

  it("counts other people's messages since you last read the chat", () => {
    expect(unreadCount(messages, 30, "u1")).toBe(1);
    expect(unreadCount(messages, 40, "u1")).toBe(0);
  });

  it("counts all of them in a chat you've never opened, but never your own", () => {
    expect(unreadCount(messages, undefined, "u1")).toBe(3);
    expect(unreadCount(messages, undefined, "u2")).toBe(1);
  });
});

describe("messageTime", () => {
  const now = new Date(2026, 10, 15, 18, 0).getTime();

  it("shows just the time today, Yesterday, or the date", () => {
    expect(messageTime(new Date(2026, 10, 15, 15, 5).getTime(), now)).toBe("3:05 PM");
    expect(messageTime(new Date(2026, 10, 14, 9, 30).getTime(), now)).toBe("Yesterday 9:30 AM");
    expect(messageTime(new Date(2026, 10, 3, 15, 5).getTime(), now)).toBe("Nov 3, 3:05 PM");
    expect(messageTime(new Date(2025, 10, 3, 15, 5).getTime(), now)).toBe("Nov 3, 2025, 3:05 PM");
  });
});

describe("messagePreview", () => {
  it("says who sent the latest message, calling you You", () => {
    expect(messagePreview(message("u2", 1, "see you at 5"), "u1")).toBe("alex: see you at 5");
    expect(messagePreview(message("u1", 1, "ok"), "u1")).toBe("You: ok");
    expect(messagePreview(undefined, "u1")).toBe("No messages yet");
  });

  it("says who shared an apartment", () => {
    const shared = { ...message("u2", 1, ""), apartment: { id: "hub", name: "Hub on Campus", address: "1001 S Wright St" } };
    expect(messagePreview(shared, "u1")).toBe("alex shared Hub on Campus");
    expect(messagePreview({ ...shared, senderUid: "u1" }, "u1")).toBe("You shared Hub on Campus");
  });
});

describe("chatKey", () => {
  it("names each chat, for remembering when you last read it", () => {
    expect(chatKey({ kind: "group", id: "AbCdEfGhIjKlMnOpQrSt" })).toBe("group_AbCdEfGhIjKlMnOpQrSt");
    expect(chatKey({ kind: "direct", id: "u1_u2" })).toBe("direct_u1_u2");
  });
});

describe("directChatId", () => {
  it("is the same for two people whoever starts the chat, so there's one chat per pair", () => {
    expect(directChatId("u2", "u1")).toBe("u1_u2");
    expect(directChatId("u1", "u2")).toBe("u1_u2");
  });
});

describe("replyQuote", () => {
  it("keeps who sent the original and its start, or a shared apartment's name", () => {
    expect(replyQuote(message("u2", 5, "x".repeat(120)))).toEqual({ id: "m5", senderUsername: "alex", preview: "x".repeat(80) });
    // Not half an emoji, which can't be saved.
    expect(replyQuote(message("u2", 5, `a${"🎉".repeat(60)}`)).preview).toBe(`a${"🎉".repeat(39)}`);
    expect(replyQuote({ ...message("u2", 6, ""), apartment: { id: "hub", name: "Hub on Campus", address: "" } })).toEqual({ id: "m6", senderUsername: "alex", preview: "Hub on Campus" });
  });
});
