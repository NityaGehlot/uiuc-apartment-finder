import { friendlyError, listLoadError, wasRefused } from "./accounts.ts";
import type { AccountState } from "./accountService.ts";
import { type BlockList, blockedMessage, blockQuestion } from "./blockList.ts";
import {
  type ChatMessage,
  type ChatRef,
  type ChatServices,
  chatKey,
  type DirectChat,
  directChatProblem,
  messagePreview,
  messageTime,
  type ReplyQuote,
  replyQuote,
  type SharedApartment,
  unreadCount,
  validateMessage,
} from "./chat.ts";
import { type Me, type RoommateGroup, sortedMembers } from "./roommates.ts";
import { fillIcons } from "./icons.ts";
import { scrollBehavior } from "./motion.ts";

export interface ChatPanelOptions {
  services: ChatServices;
  /** Who the person blocked: their one-on-one chats are hidden. */
  blockList: BlockList;
  /** The group the person is in, live (the Roommates service's watchMyGroup). */
  watchMyGroup: (uid: string, onChange: (group: RoommateGroup | null) => void, onError: (error: unknown) => void) => () => void;
  watchAccount: (onChange: (state: AccountState) => void) => void;
  currentUserId: () => string | null;
  askToSignIn: (reason: string) => void;
  /** Whether the Chat tab is the screen showing, so messages count as read. */
  isShowing: () => boolean;
  onScreenChange: (listener: () => void) => void;
  openRoommates: () => void;
  /** Shows an apartment shared in the chat on the map. */
  onShowApartment: (buildingId: string) => void;
  /** Hears when sharing becomes possible or not (signing in or out, a chat opening or going away). */
  onCanShareChange: () => void;
}

/** A chat an apartment can be shared into, as the Share in chat list names it. */
export interface ShareTarget {
  key: string;
  name: string;
  kind: ChatRef["kind"];
}

/** What the rest of the app can do with the chat: the apartment panel's Share in chat button. */
export interface ChatAccess {
  /** The person's chats, in the list's order (none when signed out). */
  shareTargets(): ShareTarget[];
  /** Shares the apartment in the chat with this key, and opens that chat. */
  share(apartment: SharedApartment, key: string): Promise<void>;
}

/** Which chats the list shows. */
type ChatFilter = "all" | "group" | "direct";
const FILTERS: { filter: ChatFilter; label: string; none: string }[] = [
  { filter: "all", label: "All", none: "No chats yet." },
  { filter: "group", label: "Groups", none: "No group chats yet." },
  { filter: "direct", label: "Direct", none: "No one-on-one chats yet." },
];

/** One chat in the list: the group chat or a one-on-one chat. */
interface ChatEntry {
  ref: ChatRef;
  key: string;
  name: string;
  /** Who's in it, under its name when it's open (nothing for a one-on-one chat, whose name says it). */
  people: string;
  /** The other person in a one-on-one chat. */
  otherUid?: string;
  /** When it was started, for ordering one-on-one chats with no messages yet. */
  startedAt: number;
}

const SIGN_IN_REASON = "Sign in to chat with your roommates.";
const NO_GROUP = "Join a roommate group to chat.";
/** Close enough to the bottom of the messages to keep following new ones. */
const FOLLOW_PX = 80;
/** How long to press and hold a message to open its menu, like Messages on a phone. */
const HOLD_MS = 500;
/** How long a message stays highlighted after its quote is clicked. */
const FOUND_MS = 1500;

/**
 * The Chat tab: the person's roommate group chat and their one-on-one chats (started with anyone by
 * username), each with live messages (who sent each and when), apartments shared from the map as
 * cards, sending with Enter, deleting their own messages, and unread counts on each chat and the tab.
 */
export function setUpChatPanel(root: HTMLElement, options: ChatPanelOptions): ChatAccess {
  const { services, blockList } = options;
  root.innerHTML = `
    <p class="chat__status" role="status" aria-live="polite"></p>
    <button type="button" class="secondary-button chat__sign-in" hidden>Sign in</button>
    <button type="button" class="secondary-button chat__go-roommates" hidden>Go to Roommates</button>
    <div class="chat__layout">
      <nav class="chat__list" aria-labelledby="chat-list-heading" hidden>
        <h3 id="chat-list-heading" class="chat__list-heading">Chats</h3>
        <div class="chat__filters" role="group" aria-label="Show"></div>
        <ul class="chat__items"></ul>
        <form class="chat__new" novalidate>
          <label class="visually-hidden" for="chat-new-username">Start a chat with a username</label>
          <input id="chat-new-username" maxlength="20" autocomplete="off" placeholder="Username" />
          <button type="submit" class="secondary-button">New chat</button>
        </form>
      </nav>
      <section class="chat__conversation" aria-labelledby="chat-title" hidden>
        <header class="chat__header">
          <h3 id="chat-title" class="chat__title"></h3>
          <p class="chat__members"></p>
          <button type="button" class="remove-button chat__block" hidden>Block</button>
        </header>
        <p class="chat__empty hint">No messages yet. Say hi!</p>
        <ol class="chat__messages" aria-label="Messages (press and hold, right-click, or press Enter on one for Reply and Delete)"></ol>
        <div class="chat__replying" hidden>
          <div class="chat__replying-text">
            <span class="chat__replying-who"></span>
            <span class="chat__replying-preview"></span>
          </div>
          <button type="button" class="chat__replying-cancel" aria-label="Cancel reply"><span data-icon="x"></span></button>
        </div>
        <form class="chat__compose" novalidate>
          <label class="visually-hidden" for="chat-message">Message</label>
          <textarea id="chat-message" rows="2" placeholder="Message" title="Enter sends; Shift+Enter starts a new line"></textarea>
          <button type="submit">Send</button>
        </form>
      </section>
    </div>`;
  fillIcons(root);

  const status = root.querySelector<HTMLElement>(".chat__status")!;
  const signInButton = root.querySelector<HTMLButtonElement>(".chat__sign-in")!;
  const roommatesButton = root.querySelector<HTMLButtonElement>(".chat__go-roommates")!;
  const list = root.querySelector<HTMLElement>(".chat__list")!;
  const items = root.querySelector<HTMLUListElement>(".chat__items")!;
  const filters = root.querySelector<HTMLElement>(".chat__filters")!;
  const newChatForm = root.querySelector<HTMLFormElement>(".chat__new")!;
  const conversation = root.querySelector<HTMLElement>(".chat__conversation")!;
  const title = root.querySelector<HTMLElement>(".chat__title")!;
  const people = root.querySelector<HTMLElement>(".chat__members")!;
  const blockButton = root.querySelector<HTMLButtonElement>(".chat__block")!;
  const empty = root.querySelector<HTMLElement>(".chat__empty")!;
  const messageList = root.querySelector<HTMLOListElement>(".chat__messages")!;
  const form = root.querySelector<HTMLFormElement>(".chat__compose")!;
  const replyingBar = root.querySelector<HTMLElement>(".chat__replying")!;
  const box = form.querySelector("textarea")!;
  const tabBadge = document.querySelector<HTMLElement>('[data-screen-tab="chat"] .tab-badge');

  let me: Me | null = null;
  let group: RoommateGroup | null = null;
  let groupLoaded = false;
  let directChats: DirectChat[] = [];
  let reads: Record<string, number> = {};
  let stopWatching: (() => void)[] = [];
  /** Every chat's messages, and how to stop watching each, by chat key. */
  const messagesByKey = new Map<string, ChatMessage[]>();
  const messageWatchers = new Map<string, () => void>();
  /** The chat that's open, by key; the first in the list when none has been picked. */
  let openKey: string | null = null;
  /** Which chats the list shows: all of them, group chats, or one-on-one chats. */
  let filter: ChatFilter = "all";
  /** The message the next one will reply to, if Reply was picked. */
  let replyingTo: ReplyQuote | null = null;
  /** The open message menu, if any. */
  let menu: HTMLElement | null = null;
  /** One-on-one chats whose spelling of the person's own name has been corrected already. */
  const namesFixed = new Set<string>();

  const setStatus = (message: string, kind: "info" | "error" = "info") => {
    status.textContent = message;
    status.dataset.kind = kind;
  };

  /** Runs a database change, showing what went wrong if it fails; `refused` says so when the rules don't allow it. */
  async function attempt(action: () => Promise<void>, refused?: string): Promise<boolean> {
    try {
      await action();
      return true;
    } catch (error) {
      setStatus(refused && wasRefused(error) ? refused : `That didn't work: ${friendlyError(error)}`, "error");
      return false;
    }
  }

  const messagesOf = (key: string) => messagesByKey.get(key) ?? [];
  const latestAt = (entry: ChatEntry) => messagesOf(entry.key).at(-1)?.sentAt ?? entry.startedAt;

  const otherIn = (chat: DirectChat, self: Me) => chat.memberUids.find((uid) => uid !== self.uid) ?? "";

  /** The group chat first, then one-on-one chats, most recent first; none with people they blocked. */
  function chats(): ChatEntry[] {
    if (!me) {
      return [];
    }
    const self = me;
    const entries: ChatEntry[] = [];
    if (group) {
      const ref: ChatRef = { kind: "group", id: group.id };
      entries.push({
        ref,
        key: chatKey(ref),
        name: group.name,
        people: sortedMembers(group)
          .map((member) => member.username)
          .join(", "),
        startedAt: group.createdAt,
      });
    }
    const allowed = blockList.isReady() ? directChats.filter((chat) => !blockList.isBlocked({ uid: otherIn(chat, self) })) : [];
    const directs = allowed.map((chat): ChatEntry => {
      const ref: ChatRef = { kind: "direct", id: chat.id };
      const otherUid = otherIn(chat, self);
      const other = chat.members[otherUid] ?? "someone";
      return { ref, key: chatKey(ref), name: other, people: "", otherUid, startedAt: chat.createdAt };
    });
    return [...entries, ...directs.sort((a, b) => latestAt(b) - latestAt(a))];
  }

  function openChat(): ChatEntry | null {
    const all = chats();
    return all.find((entry) => entry.key === openKey) ?? all[0] ?? null;
  }

  function unread(entry: ChatEntry): number {
    return me ? unreadCount(messagesOf(entry.key), reads[entry.key], me.uid) : 0;
  }

  /** Watches the messages of every chat in the list (for previews and unread counts), and stops for any that left it. */
  function watchEveryChat(): void {
    const current = new Map(chats().map((entry) => [entry.key, entry]));
    for (const [key, stop] of messageWatchers) {
      if (!current.has(key)) {
        stop();
        messageWatchers.delete(key);
        messagesByKey.delete(key);
      }
    }
    for (const [key, entry] of current) {
      if (!messageWatchers.has(key)) {
        messageWatchers.set(
          key,
          services.watchMessages(
            entry.ref,
            (latest) => {
              messagesByKey.set(key, latest);
              render();
              markReadIfShowing();
            },
            (error) => setStatus(listLoadError((error as { code?: string }).code, "messages"), "error"),
          ),
        );
      }
    }
  }

  function stopEveryChat(): void {
    for (const stop of messageWatchers.values()) {
      stop();
    }
    messageWatchers.clear();
    messagesByKey.clear();
  }

  function render(): void {
    const all = chats();
    const open = openChat();
    signInButton.hidden = me !== null;
    roommatesButton.hidden = !me || !groupLoaded || group !== null || all.length > 0;
    list.hidden = !me;
    conversation.hidden = !open;
    if (!me) {
      setStatus(SIGN_IN_REASON);
    } else if (groupLoaded && !group && all.length === 0) {
      // Don't cover up what just happened, such as blocking the only person they chatted with.
      if (!status.textContent || status.textContent === SIGN_IN_REASON) {
        setStatus(NO_GROUP);
      }
    } else if (status.textContent === SIGN_IN_REASON || status.textContent === NO_GROUP) {
      setStatus("");
    }
    renderList(all, open);
    renderMessages(open);
  }

  function renderList(all: ChatEntry[], open: ChatEntry | null): void {
    for (const button of filters.querySelectorAll<HTMLButtonElement>("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.filter === filter));
    }
    if (!me) {
      items.replaceChildren();
    } else {
      const self = me;
      const shown = all.filter((entry) => filter === "all" || entry.ref.kind === filter);
      if (shown.length === 0 && all.length > 0) {
        const none = document.createElement("li");
        none.className = "chat__none hint";
        none.textContent = FILTERS.find((each) => each.filter === filter)!.none;
        items.replaceChildren(none);
        return finishList(all);
      }
      items.replaceChildren(
        ...shown.map((entry) => {
          const item = document.createElement("li");
          const button = document.createElement("button");
          button.type = "button";
          button.className = "chat__item";
          button.setAttribute("aria-current", String(entry.key === open?.key));
          const name = document.createElement("span");
          name.className = "chat__item-name";
          name.textContent = entry.name;
          const preview = document.createElement("span");
          preview.className = "chat__item-preview";
          preview.textContent = messagePreview(messagesOf(entry.key).at(-1), self.uid);
          const count = document.createElement("span");
          count.className = "tab-badge chat__item-unread";
          count.hidden = unread(entry) === 0;
          count.textContent = badgeText(unread(entry));
          button.append(name, preview, count);
          button.addEventListener("click", () => {
            if (entry.key !== openKey) {
              replyingTo = null;
              renderReplying();
            }
            openKey = entry.key;
            setStatus("");
            render();
            markReadIfShowing();
            options.onCanShareChange();
          });
          item.append(button);
          return item;
        }),
      );
    }
    finishList(all);
  }

  /** The Chat tab's count of unread messages, across every chat (not just the ones the filter shows). */
  function finishList(all: ChatEntry[]): void {
    const total = all.reduce((sum, entry) => sum + unread(entry), 0);
    if (tabBadge) {
      tabBadge.hidden = total === 0;
      tabBadge.textContent = badgeText(total);
      tabBadge.setAttribute("aria-label", `${total} unread messages`);
    }
  }

  function renderMessages(open: ChatEntry | null): void {
    if (!me || !open) {
      messageList.replaceChildren();
      return;
    }
    const self = me;
    const messages = messagesOf(open.key);
    title.textContent = open.name;
    people.textContent = open.people;
    people.hidden = !open.people;
    blockButton.hidden = !open.otherUid;
    blockButton.setAttribute("aria-label", `Block ${open.name}`);
    empty.hidden = messages.length > 0;
    const following = messageList.scrollHeight - messageList.scrollTop - messageList.clientHeight < FOLLOW_PX;
    const now = Date.now();
    messageList.replaceChildren(
      ...messages.map((message) => {
        const mine = message.senderUid === self.uid;
        const row = document.createElement("li");
        row.className = `chat__message${mine ? " chat__message--mine" : ""}`;
        const meta = document.createElement("div");
        meta.className = "chat__meta";
        const sender = document.createElement("span");
        sender.className = "chat__sender";
        sender.textContent = message.senderUsername;
        const time = document.createElement("time");
        time.className = "chat__time";
        time.dateTime = new Date(message.sentAt).toISOString();
        time.textContent = message.pending ? "Sending…" : messageTime(message.sentAt, now);
        meta.append(sender, time);
        row.dataset.id = message.id;
        row.tabIndex = 0;
        row.setAttribute("aria-haspopup", "menu");
        if (message.replyTo) {
          row.append(quoteStrip(message.replyTo));
        }
        row.append(meta, message.apartment ? apartmentCard(message.apartment) : messageText(message.text));
        whenHeld(row, () => openMenu(row, message, mine, open.ref));
        return row;
      }),
    );
    const newest = messages.at(-1);
    if (following || newest?.senderUid === self.uid) {
      messageList.scrollTop = messageList.scrollHeight;
    }
  }

  /** Calls back when the message is pressed and held, right-clicked, or chosen with Enter. */
  function whenHeld(row: HTMLElement, onHeld: () => void): void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cancel = () => clearTimeout(timer);
    row.addEventListener("pointerdown", (event) => {
      // Not when pressing a button inside it, like a card's Show on map.
      if ((event.target as Element).closest("button")) {
        return;
      }
      cancel();
      timer = setTimeout(onHeld, HOLD_MS);
    });
    for (const end of ["pointerup", "pointerleave", "pointercancel", "pointermove"]) {
      row.addEventListener(end, (event) => {
        // A finger drifts a little while held; only a real move (a scroll) cancels.
        if (end === "pointermove" && Math.hypot((event as PointerEvent).movementX ?? 0, (event as PointerEvent).movementY ?? 0) < 4) {
          return;
        }
        cancel();
      });
    }
    row.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      cancel();
      onHeld();
    });
    row.addEventListener("keydown", (event) => {
      if ((event.key === "Enter" || event.key === "ContextMenu") && event.target === row) {
        event.preventDefault();
        onHeld();
      }
    });
  }

  function closeMenu(): void {
    menu?.remove();
    menu = null;
  }

  /** A small menu beside the message: Reply, and Delete on your own. */
  function openMenu(row: HTMLElement, message: ChatMessage, mine: boolean, chat: ChatRef): void {
    closeMenu();
    const box = document.createElement("div");
    box.className = "chat__menu";
    box.setAttribute("role", "menu");
    const item = (label: string, onPick: () => void) => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("role", "menuitem");
      button.textContent = label;
      button.addEventListener("click", () => {
        closeMenu();
        onPick();
      });
      box.append(button);
    };
    item("Reply", () => startReply(message));
    if (mine) {
      item("Delete", () => {
        if (confirm("Delete this message for everyone?")) {
          void attempt(() => services.deleteMessage(chat, message.id));
        }
      });
    }
    row.append(box);
    menu = box;
    box.querySelector("button")!.focus();
  }

  function startReply(message: ChatMessage): void {
    replyingTo = replyQuote(message);
    renderReplying();
    box.focus();
  }

  function renderReplying(): void {
    replyingBar.hidden = !replyingTo;
    if (replyingTo) {
      replyingBar.querySelector(".chat__replying-who")!.textContent = `Replying to ${replyingTo.senderUsername}`;
      replyingBar.querySelector(".chat__replying-preview")!.textContent = replyingTo.preview;
    }
  }

  /** The grey strip above a reply, quoting the original; clicking it finds the original in the chat. */
  function quoteStrip(quote: ReplyQuote): HTMLElement {
    const strip = document.createElement("button");
    strip.type = "button";
    strip.className = "chat__quote";
    strip.setAttribute("aria-label", `Reply to ${quote.senderUsername}: ${quote.preview}. Show the original`);
    const who = document.createElement("span");
    who.className = "chat__quote-who";
    who.textContent = quote.senderUsername;
    const text = document.createElement("span");
    text.className = "chat__quote-text";
    text.textContent = quote.preview;
    strip.append(who, text);
    strip.addEventListener("click", () => {
      const original = [...messageList.querySelectorAll<HTMLElement>(".chat__message")].find((each) => each.dataset.id === quote.id);
      if (!original) {
        setStatus("That message was deleted.");
        return;
      }
      original.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
      original.classList.add("chat__message--found");
      setTimeout(() => original.classList.remove("chat__message--found"), FOUND_MS);
    });
    return strip;
  }

  function messageText(typed: string): HTMLElement {
    const text = document.createElement("p");
    text.className = "chat__text";
    // textContent, so a message is always shown as typed and never runs as page code.
    text.textContent = typed;
    return text;
  }

  function apartmentCard(apartment: SharedApartment): HTMLElement {
    const card = document.createElement("div");
    card.className = "chat__card";
    const name = document.createElement("strong");
    name.className = "chat__card-name";
    name.textContent = apartment.name;
    const address = document.createElement("span");
    address.className = "chat__card-address";
    address.textContent = apartment.address;
    const map = document.createElement("button");
    map.type = "button";
    map.className = "secondary-button chat__card-map";
    map.textContent = "Show on map";
    map.addEventListener("click", () => options.onShowApartment(apartment.id));
    card.append(name, address, map);
    return card;
  }

  /** While a chat is open on screen, everything in it counts as read. */
  function markReadIfShowing(): void {
    const open = openChat();
    if (!me || !open || !options.isShowing() || document.visibilityState === "hidden") {
      return;
    }
    // The server's time on the newest message, so a message from someone with a fast clock isn't missed.
    const newest = messagesOf(open.key)
      .filter((message) => !message.pending)
      .at(-1)?.sentAt;
    if (newest === undefined || (reads[open.key] ?? -1) >= newest) {
      return;
    }
    reads = { ...reads, [open.key]: newest };
    render();
    void attempt(() => services.markRead(me!.uid, open.key, newest));
  }

  /** In a one-on-one chat someone else started, their spelling of this person's name is replaced with the exact one. */
  function fixMyNames(): void {
    if (!me) {
      return;
    }
    const self = me;
    for (const chat of directChats) {
      if (chat.members[self.uid] !== self.username && !namesFixed.has(chat.id)) {
        namesFixed.add(chat.id);
        void attempt(() => services.useMyExactName(chat, self));
      }
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const open = openChat();
    if (!me || !open) {
      return;
    }
    const text = box.value;
    const problem = validateMessage(text);
    if (problem) {
      setStatus(problem, "error");
      return;
    }
    setStatus("");
    box.value = "";
    const quote = replyingTo ?? undefined;
    replyingTo = null;
    renderReplying();
    void attempt(() => services.send(open.ref, me!, text.trim(), quote), "Your message couldn't be sent.").then((sent) => {
      // Give the text back so nothing typed is lost.
      if (!sent && !box.value) {
        box.value = text;
      }
    });
  });

  box.addEventListener("keydown", (event) => {
    // Enter sends; Shift+Enter (or Enter while picking an accented letter) types a new line.
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  newChatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!me) {
      return;
    }
    const self = me;
    const input = newChatForm.querySelector("input")!;
    const typed = input.value.trim();
    const problem = directChatProblem(typed, self.username);
    if (problem) {
      setStatus(problem, "error");
      return;
    }
    if (blockList.isBlocked({ username: typed })) {
      setStatus(`You blocked ${typed}. To chat, unblock them in your profile.`, "error");
      return;
    }
    void attempt(async () => {
      const result = await services.startDirectChat(self, typed);
      if (result === "no-such-user") {
        setStatus(`No one has the username “${typed}”.`, "error");
        return;
      }
      if (!directChats.some((chat) => chat.id === result.id)) {
        directChats = [...directChats, result];
      }
      openKey = chatKey({ kind: "direct", id: result.id });
      input.value = "";
      setStatus("");
      watchEveryChat();
      render();
      options.onCanShareChange();
      box.focus();
    }, `Couldn't start a chat with ${typed}.`);
  });

  blockButton.addEventListener("click", () => {
    const open = openChat();
    if (open?.otherUid && confirm(blockQuestion(open.name))) {
      const { otherUid, name } = open;
      void attempt(async () => {
        await blockList.block({ uid: otherUid, username: name });
        setStatus(blockedMessage(name));
      });
    }
  });

  for (const { filter: each, label } of FILTERS) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.filter = each;
    button.textContent = label;
    button.addEventListener("click", () => {
      filter = each;
      render();
    });
    filters.append(button);
  }

  replyingBar.querySelector(".chat__replying-cancel")!.addEventListener("click", () => {
    replyingTo = null;
    renderReplying();
    box.focus();
  });
  // A click anywhere else, or Escape, closes an open message menu.
  document.addEventListener("click", (event) => {
    if (menu && !menu.contains(event.target as Node)) {
      closeMenu();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeMenu();
    }
  });

  signInButton.addEventListener("click", () => options.askToSignIn(SIGN_IN_REASON));
  roommatesButton.addEventListener("click", () => options.openRoommates());
  options.onScreenChange(() => markReadIfShowing());
  document.addEventListener("visibilitychange", () => markReadIfShowing());

  /** After the list of chats changes: watch the new ones, redraw, and let the Share button know. */
  function chatsChanged(): void {
    watchEveryChat();
    render();
    markReadIfShowing();
    options.onCanShareChange();
  }

  blockList.onChange(chatsChanged);

  options.watchAccount((state) => {
    for (const stop of stopWatching) {
      stop();
    }
    stopWatching = [];
    stopEveryChat();
    group = null;
    groupLoaded = false;
    directChats = [];
    reads = {};
    openKey = null;
    namesFixed.clear();
    const uid = options.currentUserId();
    me = state.status === "signed-in" && uid ? { uid, username: state.profile.username } : null;
    if (me) {
      const onError = (error: unknown) => setStatus(listLoadError((error as { code?: string }).code, "chats"), "error");
      stopWatching = [
        options.watchMyGroup(
          me.uid,
          (latest) => {
            group = latest;
            groupLoaded = true;
            chatsChanged();
          },
          onError,
        ),
        services.watchMyDirectChats(
          me.uid,
          (latest) => {
            directChats = latest;
            fixMyNames();
            chatsChanged();
          },
          onError,
        ),
        services.watchReads(
          me.uid,
          (latest) => {
            // Keep a newer read time this page just saved until the database catches up.
            reads = { ...latest, ...Object.fromEntries(Object.entries(reads).filter(([key, at]) => at > (latest[key] ?? -1))) };
            render();
            markReadIfShowing();
          },
          onError,
        ),
      ];
    }
    render();
    options.onCanShareChange();
  });

  return {
    shareTargets: () => chats().map((entry) => ({ key: entry.key, name: entry.name, kind: entry.ref.kind })),
    async share(apartment, key) {
      const target = chats().find((entry) => entry.key === key);
      if (me && target) {
        await services.shareApartment(target.ref, me, apartment);
        // Open that chat, so the card is in view when the Chat tab opens.
        openKey = key;
        render();
      }
    },
  };
}

function badgeText(count: number): string {
  return count > 99 ? "99+" : String(count);
}
