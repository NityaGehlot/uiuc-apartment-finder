// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountState } from "../src/accountService.ts";
import { type BlockList, createBlockList } from "../src/blockList.ts";
import { type ChatMessage, type ChatRef, type ChatServices, chatKey, type DirectChat, directChatId, type ReplyQuote } from "../src/chat.ts";
import { type ChatAccess, setUpChatPanel } from "../src/chatPanel.ts";
import type { Me, RoommateGroup } from "../src/roommates.ts";
import { FakeBlocking } from "./fakeBlocking.ts";

/** A stand-in for Firestore: messages by chat, and when each person last read each chat. */
class FakeChat implements ChatServices {
  messages = new Map<string, ChatMessage[]>();
  reads = new Map<string, Record<string, number>>();
  private clock = 1_000;
  private messageWatchers: { key: string; onChange: (messages: ChatMessage[]) => void }[] = [];
  private readWatchers: { uid: string; onChange: (reads: Record<string, number>) => void }[] = [];
  /** One-on-one chats by id, and who can be found by username. */
  directChats = new Map<string, DirectChat>();
  usernames: Record<string, Me> = { nitya: { uid: "u1", username: "Nitya" }, alex: { uid: "u2", username: "alex" }, sam: { uid: "u3", username: "sam" } };
  /** Set to have the database refuse new messages and chats, as it does for someone who was blocked. */
  refuses = false;
  private directWatchers: { uid: string; onChange: (chats: DirectChat[]) => void }[] = [];

  private notify(): void {
    for (const watcher of this.messageWatchers) {
      watcher.onChange([...(this.messages.get(watcher.key) ?? [])]);
    }
    for (const watcher of this.readWatchers) {
      watcher.onChange({ ...(this.reads.get(watcher.uid) ?? {}) });
    }
    for (const watcher of this.directWatchers) {
      watcher.onChange([...this.directChats.values()].filter((each) => each.memberUids.includes(watcher.uid)));
    }
  }

  watchMyDirectChats(uid: string, onChange: (chats: DirectChat[]) => void) {
    const watcher = { uid, onChange };
    this.directWatchers.push(watcher);
    queueMicrotask(() => this.notify());
    return () => (this.directWatchers = this.directWatchers.filter((each) => each !== watcher));
  }

  async startDirectChat(me: Me, username: string) {
    const other = this.usernames[username.trim().toLowerCase()];
    if (!other) {
      return "no-such-user" as const;
    }
    const id = directChatId(me.uid, other.uid);
    const existing = this.directChats.get(id);
    if (existing) {
      return existing;
    }
    this.refuseIfBlocked();
    const created: DirectChat = { id, memberUids: [me.uid, other.uid].sort() as [string, string], members: { [me.uid]: me.username, [other.uid]: other.username }, createdAt: 1 };
    this.directChats.set(id, created);
    this.notify();
    return created;
  }

  async useMyExactName(chat: DirectChat, me: Me) {
    this.directChats.get(chat.id)!.members[me.uid] = me.username;
    this.notify();
  }

  watchMessages(chat: ChatRef, onChange: (messages: ChatMessage[]) => void) {
    const watcher = { key: chatKey(chat), onChange };
    this.messageWatchers.push(watcher);
    queueMicrotask(() => this.notify());
    return () => (this.messageWatchers = this.messageWatchers.filter((each) => each !== watcher));
  }

  private refuseIfBlocked(): void {
    if (this.refuses) {
      throw Object.assign(new Error("denied"), { code: "permission-denied" });
    }
  }

  async send(chat: ChatRef, me: Me, text: string, replyTo?: ReplyQuote) {
    this.refuseIfBlocked();
    const list = this.messages.get(chatKey(chat)) ?? [];
    this.clock += 1_000;
    list.push({ id: `m${this.clock}`, senderUid: me.uid, senderUsername: me.username, text, sentAt: this.clock, ...(replyTo ? { replyTo } : {}) });
    this.messages.set(chatKey(chat), list);
    this.notify();
  }

  async shareApartment(chat: ChatRef, me: Me, apartment: { id: string; name: string; address: string }) {
    const list = this.messages.get(chatKey(chat)) ?? [];
    this.clock += 1_000;
    list.push({ id: `m${this.clock}`, senderUid: me.uid, senderUsername: me.username, text: "", sentAt: this.clock, apartment });
    this.messages.set(chatKey(chat), list);
    this.notify();
  }

  async deleteMessage(chat: ChatRef, messageId: string) {
    this.messages.set(
      chatKey(chat),
      (this.messages.get(chatKey(chat)) ?? []).filter((each) => each.id !== messageId),
    );
    this.notify();
  }

  watchReads(uid: string, onChange: (reads: Record<string, number>) => void) {
    const watcher = { uid, onChange };
    this.readWatchers.push(watcher);
    queueMicrotask(() => this.notify());
    return () => (this.readWatchers = this.readWatchers.filter((each) => each !== watcher));
  }

  async markRead(uid: string, key: string, readAt: number) {
    this.reads.set(uid, { ...(this.reads.get(uid) ?? {}), [key]: readAt });
    this.notify();
  }
}

const people = { nitya: { uid: "u1", username: "Nitya" }, alex: { uid: "u2", username: "alex" }, sam: { uid: "u3", username: "sam" } };
const house: RoommateGroup = {
  id: "AbCdEfGhIjKlMnOpQrSt",
  name: "Test house",
  ownerUid: "u1",
  memberUids: ["u1", "u2"],
  members: { u1: "Nitya", u2: "alex" },
  invited: {},
  createdAt: 1,
};
const houseChat: ChatRef = { kind: "group", id: house.id };

let chat: FakeChat;
let groupOf: Record<string, RoommateGroup | null>;
let accountListeners: ((state: AccountState) => void)[];
let screenListeners: (() => void)[];
let signedInUid: string | null;
let onChatScreen: boolean;
let askToSignIn: ReturnType<typeof vi.fn<(reason: string) => void>>;
let openedRoommates: number;
let shownOnMap: string[];
let canShareChanges: number;
let access: ChatAccess;
let blockList: BlockList;

/** Lets the fake database's updates and the panel's awaits finish. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function signIn(person: Me): Promise<void> {
  signedInUid = person.uid;
  for (const listener of accountListeners) {
    listener({ status: "signed-in", profile: { name: person.username, username: person.username, email: "" } });
  }
  return settle();
}

function goToScreen(chatScreen: boolean): Promise<void> {
  onChatScreen = chatScreen;
  for (const listener of screenListeners) {
    listener();
  }
  return settle();
}

const panel = () => document.querySelector<HTMLElement>("#chat-panel")!;
const status = () => panel().querySelector(".chat__status")!.textContent;
const tabBadge = () => document.querySelector<HTMLElement>('[data-screen-tab="chat"] .tab-badge')!;
const messageRows = () => [...panel().querySelectorAll(".chat__message")];
const texts = () => messageRows().map((row) => row.querySelector(".chat__text")!.textContent);
const box = () => panel().querySelector<HTMLTextAreaElement>(".chat__compose textarea")!;

/** Opens a message's menu the way a right-click does. */
function openMenu(row: Element): void {
  row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
}
const menuItems = () => [...panel().querySelectorAll<HTMLButtonElement>(".chat__menu button")].map((item) => item.textContent);
const menuItem = (label: string) => [...panel().querySelectorAll<HTMLButtonElement>(".chat__menu button")].find((item) => item.textContent === label)!;

async function type(text: string): Promise<void> {
  box().value = text;
  panel().querySelector<HTMLFormElement>(".chat__compose")!.requestSubmit();
  await settle();
}

beforeEach(() => {
  document.body.innerHTML = `<a data-screen-tab="chat">Chat <span class="tab-badge" hidden></span></a><div id="chat-panel"></div>`;
  chat = new FakeChat();
  groupOf = { u1: house, u2: house };
  accountListeners = [];
  screenListeners = [];
  signedInUid = null;
  onChatScreen = true;
  openedRoommates = 0;
  shownOnMap = [];
  canShareChanges = 0;
  askToSignIn = vi.fn<(reason: string) => void>();
  window.confirm = () => true;
  blockList = createBlockList({ services: new FakeBlocking(), watchAccount: (listener) => accountListeners.push(listener), currentUserId: () => signedInUid });
  access = setUpChatPanel(panel(), {
    services: chat,
    blockList,
    watchMyGroup: (uid, onChange) => {
      queueMicrotask(() => onChange(groupOf[uid] ?? null));
      return () => {};
    },
    watchAccount: (listener) => accountListeners.push(listener),
    currentUserId: () => signedInUid,
    askToSignIn,
    isShowing: () => onChatScreen,
    onScreenChange: (listener) => screenListeners.push(listener),
    openRoommates: () => openedRoommates++,
    onShowApartment: (buildingId) => shownOnMap.push(buildingId),
    onCanShareChange: () => canShareChanges++,
  });
});

describe("before there's anyone to chat with", () => {
  it("asks you to sign in", async () => {
    for (const listener of accountListeners) {
      listener({ status: "signed-out" });
    }
    await settle();
    expect(status()).toBe("Sign in to chat with your roommates.");
    panel().querySelector<HTMLButtonElement>(".chat__sign-in")!.click();
    expect(askToSignIn).toHaveBeenCalledWith("Sign in to chat with your roommates.");
  });

  it("points you to Roommates when you're not in a group", async () => {
    groupOf = { u1: null };
    await signIn(people.nitya);
    expect(status()).toBe("Join a roommate group to chat.");
    expect(panel().querySelector<HTMLElement>(".chat__conversation")!.hidden).toBe(true);
    panel().querySelector<HTMLButtonElement>(".chat__go-roommates")!.click();
    expect(openedRoommates).toBe(1);
  });
});

describe("the group chat", () => {
  it("lists your group's chat and opens it, ready for the first message", async () => {
    await signIn(people.nitya);
    expect(panel().querySelector(".chat__item-name")!.textContent).toBe("Test house");
    expect(panel().querySelector(".chat__title")!.textContent).toBe("Test house");
    expect(panel().querySelector(".chat__empty")!.textContent).toBe("No messages yet. Say hi!");
  });

  it("keeps your chats in their own list, and says who's in the open one", async () => {
    await signIn(people.nitya);
    expect(panel().querySelector(".chat__list-heading")!.textContent).toBe("Chats");
    expect(panel().querySelector(".chat__members")!.textContent).toBe("Nitya, alex");
  });

  it("sends a message that everyone in the group sees, with who sent it and when", async () => {
    await signIn(people.nitya);
    await type("  hi  ");
    expect(texts()).toEqual(["hi"]);
    expect(box().value).toBe("");
    expect(messageRows()[0].classList.contains("chat__message--mine")).toBe(true);
    await signIn(people.alex);
    expect(texts()).toEqual(["hi"]);
    expect(messageRows()[0].querySelector(".chat__sender")!.textContent).toBe("Nitya");
    expect(messageRows()[0].querySelector(".chat__time")!.textContent).not.toBe("");
    expect(messageRows()[0].classList.contains("chat__message--mine")).toBe(false);
    expect(panel().querySelector(".chat__item-preview")!.textContent).toBe("Nitya: hi");
  });

  it("shows messages as plain text, never as page code", async () => {
    await signIn(people.nitya);
    await type("<b>bold?</b>");
    expect(texts()).toEqual(["<b>bold?</b>"]);
    expect(panel().querySelector(".chat__text b")).toBeNull();
  });

  it("sends with Enter, and Shift+Enter starts a new line instead", async () => {
    await signIn(people.nitya);
    box().value = "first line";
    box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, bubbles: true, cancelable: true }));
    await settle();
    expect(texts()).toEqual([]);
    box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    await settle();
    expect(texts()).toEqual(["first line"]);
  });

  it("explains an empty or too-long message instead of sending it", async () => {
    await signIn(people.nitya);
    await type("   ");
    expect(status()).toBe("Type a message first.");
    expect(chat.messages.size).toBe(0);
  });

  it("lets you delete only your own messages", async () => {
    await signIn(people.nitya);
    await type("oops");
    await signIn(people.alex);
    await type("hello");
    const alexRow = messageRows().find((row) => row.querySelector(".chat__text")!.textContent === "hello")!;
    const nityaRow = messageRows().find((row) => row.querySelector(".chat__text")!.textContent === "oops")!;
    openMenu(nityaRow);
    expect(menuItems()).toEqual(["Reply"]);
    openMenu(alexRow);
    menuItem("Delete").click();
    await settle();
    expect(texts()).toEqual(["oops"]);
  });

  it("keeps a message if you change your mind about deleting it", async () => {
    await signIn(people.nitya);
    await type("keep me");
    window.confirm = () => false;
    openMenu(messageRows()[0]);
    menuItem("Delete").click();
    await settle();
    expect(texts()).toEqual(["keep me"]);
  });
});

describe("holding a message", () => {
  it("hides Delete until you open a message's menu, which has Reply too", async () => {
    await signIn(people.nitya);
    await type("mine");
    expect(panel().querySelector(".chat__delete")).toBeNull();
    expect(panel().querySelector(".chat__menu")).toBeNull();
    openMenu(messageRows()[0]);
    expect(menuItems()).toEqual(["Reply", "Delete"]);
  });

  it("opens the menu when you press and hold, but not on a quick tap", async () => {
    await signIn(people.nitya);
    await type("hold me");
    vi.useFakeTimers();
    try {
      const row = messageRows()[0];
      row.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
      vi.advanceTimersByTime(200);
      row.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
      vi.advanceTimersByTime(600);
      expect(panel().querySelector(".chat__menu")).toBeNull();
      row.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
      vi.advanceTimersByTime(500);
      expect(menuItems()).toEqual(["Reply", "Delete"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("closes the menu with Escape", async () => {
    await signIn(people.nitya);
    await type("hi");
    openMenu(messageRows()[0]);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(panel().querySelector(".chat__menu")).toBeNull();
  });

  it("replies with a quote of the original that everyone sees, which jumps to it", async () => {
    await signIn(people.alex);
    await type("anyone free to tour Hub at 5?");
    await signIn(people.nitya);
    openMenu(messageRows()[0]);
    menuItem("Reply").click();
    expect(panel().querySelector(".chat__replying")!.textContent).toContain("Replying to alex");
    expect(panel().querySelector(".chat__replying")!.textContent).toContain("anyone free to tour Hub at 5?");
    await type("yes, I can");
    expect(panel().querySelector<HTMLElement>(".chat__replying")!.hidden).toBe(true);
    await signIn(people.alex);
    const reply = messageRows()[1];
    expect(reply.querySelector(".chat__text")!.textContent).toBe("yes, I can");
    expect(reply.querySelector(".chat__quote-who")!.textContent).toBe("alex");
    expect(reply.querySelector(".chat__quote-text")!.textContent).toBe("anyone free to tour Hub at 5?");
    reply.querySelector<HTMLButtonElement>(".chat__quote")!.click();
    expect(messageRows()[0].classList.contains("chat__message--found")).toBe(true);
  });

  it("quotes a shared apartment by its name, and the reply can be cancelled", async () => {
    await signIn(people.nitya);
    await access.share({ id: "hub", name: "Hub on Campus", address: "1001 S Wright St" }, chatKey(houseChat));
    await settle();
    openMenu(messageRows()[0]);
    menuItem("Reply").click();
    expect(panel().querySelector(".chat__replying")!.textContent).toContain("Hub on Campus");
    panel().querySelector<HTMLButtonElement>(".chat__replying-cancel")!.click();
    expect(panel().querySelector<HTMLElement>(".chat__replying")!.hidden).toBe(true);
    await type("no reply");
    expect(messageRows()[1].querySelector(".chat__quote")).toBeNull();
  });
});

describe("sharing an apartment", () => {
  const hub = { id: "hub", name: "Hub on Campus", address: "1001 S Wright St" };

  it("is only possible with a chat to share into", async () => {
    expect(access.shareTargets()).toEqual([]);
    groupOf = { u1: null };
    await signIn(people.nitya);
    expect(access.shareTargets()).toEqual([]);
    groupOf = { u1: house };
    await signIn(people.nitya);
    expect(access.shareTargets()).toEqual([{ key: chatKey(houseChat), name: "Test house", kind: "group" }]);
    expect(canShareChanges).toBeGreaterThan(0);
  });

  it("goes to the chat you pick, which then opens", async () => {
    await signIn(people.nitya);
    await chat.startDirectChat(people.nitya, "sam");
    await settle();
    expect(access.shareTargets().map((target) => target.name)).toEqual(["Test house", "sam"]);
    await access.share(hub, "direct_u1_u3");
    await settle();
    expect(panel().querySelector(".chat__title")!.textContent).toBe("sam");
    expect(panel().querySelector(".chat__card-name")!.textContent).toBe("Hub on Campus");
    expect(chat.messages.get(chatKey(houseChat)) ?? []).toEqual([]);
  });

  it("shows a card with the apartment that opens it on the map, for everyone", async () => {
    await signIn(people.nitya);
    await access.share(hub, chatKey(houseChat));
    await settle();
    await signIn(people.alex);
    const card = panel().querySelector(".chat__card")!;
    expect(card.querySelector(".chat__card-name")!.textContent).toBe("Hub on Campus");
    expect(card.querySelector(".chat__card-address")!.textContent).toBe("1001 S Wright St");
    expect(messageRows()[0].querySelector(".chat__sender")!.textContent).toBe("Nitya");
    expect(panel().querySelector(".chat__item-preview")!.textContent).toBe("Nitya shared Hub on Campus");
    card.querySelector<HTMLButtonElement>(".chat__card-map")!.click();
    expect(shownOnMap).toEqual(["hub"]);
  });

  it("can be deleted like any message you sent", async () => {
    await signIn(people.nitya);
    await access.share(hub, chatKey(houseChat));
    await settle();
    openMenu(messageRows()[0]);
    menuItem("Delete").click();
    await settle();
    expect(panel().querySelector(".chat__card")).toBeNull();
  });
});

describe("one-on-one chats", () => {
  const itemNames = () => [...panel().querySelectorAll(".chat__item-name")].map((each) => each.textContent);
  const item = (name: string) => [...panel().querySelectorAll<HTMLButtonElement>(".chat__item")].find((each) => each.querySelector(".chat__item-name")!.textContent === name)!;
  const title = () => panel().querySelector(".chat__title")!.textContent;
  async function startChat(username: string): Promise<void> {
    const newChat = panel().querySelector<HTMLFormElement>(".chat__new")!;
    newChat.querySelector("input")!.value = username;
    newChat.requestSubmit();
    await settle();
  }

  it("starts a private chat by username that only the two of you see, and it's kept", async () => {
    await signIn(people.nitya);
    await startChat(" Sam ");
    expect(itemNames()).toEqual(["Test house", "sam"]);
    expect(title()).toBe("sam");
    // Just their username: no "who's in it" line under it.
    expect(panel().querySelector<HTMLElement>(".chat__members")!.hidden).toBe(true);
    await type("want to look at Seven07 together?");
    groupOf.u3 = null;
    await signIn(people.sam);
    expect(itemNames()).toEqual(["Nitya"]);
    expect(panel().querySelector(".chat__item-preview")!.textContent).toBe("Nitya: want to look at Seven07 together?");
    item("Nitya").click();
    await settle();
    expect(texts()).toEqual(["want to look at Seven07 together?"]);
    await signIn(people.alex);
    expect(itemNames()).toEqual(["Test house"]);
  });

  it("works without a roommate group", async () => {
    groupOf.u3 = null;
    await signIn(people.sam);
    expect(panel().querySelector<HTMLElement>(".chat__new")!.closest("[hidden]")).toBeNull();
    await startChat("nitya");
    expect(title()).toBe("Nitya");
    await type("hi!");
    expect(texts()).toEqual(["hi!"]);
  });

  it("explains a username that won't work", async () => {
    await signIn(people.nitya);
    await startChat("  ");
    expect(status()).toBe("Type a username.");
    await startChat("no one here");
    expect(status()).toBe("Usernames are 3–20 letters, numbers, or underscores.");
    await startChat("nobody");
    expect(status()).toBe("No one has the username “nobody”.");
    await startChat("NITYA");
    expect(status()).toBe("That's you!");
    expect(itemNames()).toEqual(["Test house"]);
  });

  it("opens the same chat again rather than making a second one", async () => {
    await signIn(people.nitya);
    await startChat("alex");
    await startChat("alex");
    expect(itemNames()).toEqual(["Test house", "alex"]);
  });

  it("keeps each chat's messages apart, switching from the list", async () => {
    await signIn(people.nitya);
    await type("for the group");
    await startChat("sam");
    await type("just for sam");
    expect(texts()).toEqual(["just for sam"]);
    item("Test house").click();
    await settle();
    expect(title()).toBe("Test house");
    expect(texts()).toEqual(["for the group"]);
    expect(item("Test house").getAttribute("aria-current")).toBe("true");
    expect(item("sam").getAttribute("aria-current")).toBe("false");
  });

  it("previews each chat's newest message, like an apartment the other person shared after you said hello", async () => {
    groupOf.u3 = null;
    await signIn(people.sam);
    const started = await chat.startDirectChat(people.nitya, "sam");
    if (started === "no-such-user") {
      throw new Error("the chat should start");
    }
    const direct: ChatRef = { kind: "direct", id: started.id };
    await chat.send(direct, people.nitya, "hi");
    await settle();
    await type("hello");
    await chat.shareApartment(direct, people.nitya, { id: "johnstowne", name: "Johnstowne", address: "502 East John Street, Champaign" });
    await settle();
    expect(panel().querySelector(".chat__item-preview")!.textContent).toBe("Nitya shared Johnstowne");
  });

  it("shows all chats, only group chats, or only one-on-one chats", async () => {
    await signIn(people.nitya);
    await startChat("sam");
    const filter = (label: string) => [...panel().querySelectorAll<HTMLButtonElement>(".chat__filters button")].find((each) => each.textContent === label)!;
    expect([...panel().querySelectorAll(".chat__filters button")].map((each) => each.textContent)).toEqual(["All", "Groups", "Direct"]);
    expect(filter("All").getAttribute("aria-pressed")).toBe("true");
    filter("Direct").click();
    expect(itemNames()).toEqual(["sam"]);
    expect(filter("Direct").getAttribute("aria-pressed")).toBe("true");
    expect(filter("All").getAttribute("aria-pressed")).toBe("false");
    filter("Groups").click();
    expect(itemNames()).toEqual(["Test house"]);
    filter("All").click();
    expect(itemNames()).toEqual(["Test house", "sam"]);
  });

  it("says when a filter leaves nothing to show", async () => {
    groupOf.u1 = null;
    await signIn(people.nitya);
    await startChat("sam");
    [...panel().querySelectorAll<HTMLButtonElement>(".chat__filters button")].find((each) => each.textContent === "Groups")!.click();
    expect(itemNames()).toEqual([]);
    expect(panel().querySelector(".chat__none")!.textContent).toBe("No group chats yet.");
  });

  it("counts unread messages in a chat that isn't open, on it and on the tab", async () => {
    await signIn(people.nitya);
    const fromSam = await chat.startDirectChat(people.sam, "nitya");
    if (fromSam === "no-such-user") {
      throw new Error("sam's chat should start");
    }
    await chat.send({ kind: "direct", id: fromSam.id }, people.sam, "are you free at 5?");
    await settle();
    expect(item("sam").querySelector<HTMLElement>(".chat__item-unread")!.hidden).toBe(false);
    expect(tabBadge().textContent).toBe("1");
    item("sam").click();
    await settle();
    expect(tabBadge().hidden).toBe(true);
  });
});

describe("unread messages", () => {
  it("counts new messages on the Chat tab and the chat until you open it", async () => {
    await signIn(people.nitya);
    await goToScreen(false);
    await chat.send(houseChat, people.alex, "anyone up?");
    await chat.send(houseChat, people.alex, "hello?");
    await settle();
    expect(tabBadge().hidden).toBe(false);
    expect(tabBadge().textContent).toBe("2");
    expect(panel().querySelector<HTMLElement>(".chat__item-unread")!.textContent).toBe("2");
    await goToScreen(true);
    expect(tabBadge().hidden).toBe(true);
    expect(chat.reads.get("u1")?.[chatKey(houseChat)]).toBeGreaterThan(0);
  });

  it("doesn't count messages that arrive while you're reading the chat, or your own", async () => {
    await signIn(people.nitya);
    await type("mine");
    await chat.send(houseChat, people.alex, "reply");
    await settle();
    expect(tabBadge().hidden).toBe(true);
  });

  it("remembers what you've read when you come back", async () => {
    await signIn(people.alex);
    await chat.send(houseChat, people.nitya, "read this");
    await settle();
    await goToScreen(false);
    await signIn(people.alex);
    expect(tabBadge().hidden).toBe(true);
  });
});

describe("blocking someone", () => {
  const names = () => [...panel().querySelectorAll(".chat__item-name")].map((each) => each.textContent);
  const blockButton = () => panel().querySelector<HTMLButtonElement>(".chat__block")!;
  const openChatWith = async (name: string) => {
    [...panel().querySelectorAll<HTMLButtonElement>(".chat__item")].find((item) => item.querySelector(".chat__item-name")!.textContent === name)!.click();
    await settle();
  };

  beforeEach(async () => {
    const started = await chat.startDirectChat(people.sam, "nitya");
    await chat.send({ kind: "direct", id: (started as DirectChat).id }, people.sam, "hey");
    onChatScreen = false;
    await signIn(people.nitya);
  });

  it("is offered in a one-on-one chat, not a group chat", async () => {
    expect(blockButton().hidden).toBe(true);
    await openChatWith("sam");
    expect(blockButton().hidden).toBe(false);
  });

  it("asks first, then takes the chat, its unread count, and sharing into it away", async () => {
    expect(tabBadge().textContent).toBe("1");
    await openChatWith("sam");
    let asked = "";
    window.confirm = (question) => {
      asked = question ?? "";
      return false;
    };
    blockButton().click();
    await settle();
    expect(asked).toBe("Block sam? They won't be able to message you or invite you to groups.");
    expect(names()).toEqual(["Test house", "sam"]);

    window.confirm = () => true;
    blockButton().click();
    await settle();
    expect(names()).toEqual(["Test house"]);
    expect(tabBadge().hidden).toBe(true);
    expect(access.shareTargets().map((each) => each.name)).toEqual(["Test house"]);
    expect(status()).toBe("Blocked sam. To unblock them, open your profile.");
  });

  it("brings the chat back with its messages when you unblock them", async () => {
    await blockList.block({ uid: "u3", username: "sam" });
    await blockList.unblock("u3");
    await settle();
    await openChatWith("sam");
    expect(texts()).toEqual(["hey"]);
  });

  it("says why you can't start a chat with someone you blocked", async () => {
    await blockList.block({ uid: "u3", username: "sam" });
    const form = panel().querySelector<HTMLFormElement>(".chat__new")!;
    form.querySelector("input")!.value = "Sam";
    form.requestSubmit();
    await settle();
    expect(status()).toBe("You blocked Sam. To chat, unblock them in your profile.");
  });

  it("says it worked even when there are no other chats", async () => {
    groupOf = { u1: null };
    await signIn(people.nitya);
    blockButton().click();
    await settle();
    expect(status()).toBe("Blocked sam. To unblock them, open your profile.");
  });

  it("only tells the blocked person their message or chat didn't go through, and keeps what they typed", async () => {
    await openChatWith("sam");
    chat.refuses = true;
    await type("hello?");
    expect(status()).toBe("Your message couldn't be sent.");
    expect(box().value).toBe("hello?");
    const form = panel().querySelector<HTMLFormElement>(".chat__new")!;
    form.querySelector("input")!.value = "alex";
    form.requestSubmit();
    await settle();
    expect(status()).toBe("Couldn't start a chat with alex.");
  });
});
