import { friendlyError, listLoadError } from "./accounts.ts";
import type { AccountState } from "./accountService.ts";
import {
  type ChatMessage,
  type ChatRef,
  type ChatServices,
  chatKey,
  messagePreview,
  messageTime,
  type SharedApartment,
  unreadCount,
  validateMessage,
} from "./chat.ts";
import { type Me, type RoommateGroup, sortedMembers } from "./roommates.ts";

export interface ChatPanelOptions {
  services: ChatServices;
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
  /** Hears when sharing becomes possible or not (signing in or out, joining or leaving a group). */
  onCanShareChange: () => void;
}

/** What the rest of the app can do with the chat: the apartment panel's Share in chat button. */
export interface ChatAccess {
  canShare(): boolean;
  share(apartment: SharedApartment): Promise<void>;
}

const SIGN_IN_REASON = "Sign in to chat with your roommates.";
const NO_GROUP = "Make or join a group on the Roommates tab to get a group chat with your roommates.";
/** Close enough to the bottom of the messages to keep following new ones. */
const FOLLOW_PX = 80;

/**
 * The Chat tab: the person's roommate group chat, with live messages (who sent each and when),
 * apartments shared from the map as cards, sending with Enter, deleting their own messages, and
 * unread counts on the chat and the tab.
 */
export function setUpChatPanel(root: HTMLElement, options: ChatPanelOptions): ChatAccess {
  const { services } = options;
  root.innerHTML = `
    <p class="chat__status" role="status" aria-live="polite"></p>
    <button type="button" class="secondary-button chat__sign-in" hidden>Sign in</button>
    <button type="button" class="secondary-button chat__go-roommates" hidden>Go to Roommates</button>
    <div class="chat__layout">
      <nav class="chat__list" aria-labelledby="chat-list-heading" hidden>
        <h3 id="chat-list-heading" class="chat__list-heading">Chats</h3>
        <ul class="chat__items"></ul>
      </nav>
      <section class="chat__conversation" aria-labelledby="chat-title" hidden>
        <header class="chat__header">
          <h3 id="chat-title" class="chat__title"></h3>
          <p class="chat__members"></p>
        </header>
        <p class="chat__empty hint">No messages yet. Say hi!</p>
        <ol class="chat__messages" aria-label="Messages"></ol>
        <form class="chat__compose" novalidate>
          <label class="visually-hidden" for="chat-message">Message</label>
          <textarea id="chat-message" rows="2" maxlength="1000" placeholder="Message your roommates" title="Enter sends; Shift+Enter starts a new line"></textarea>
          <button type="submit">Send</button>
        </form>
      </section>
    </div>`;

  const status = root.querySelector<HTMLElement>(".chat__status")!;
  const signInButton = root.querySelector<HTMLButtonElement>(".chat__sign-in")!;
  const roommatesButton = root.querySelector<HTMLButtonElement>(".chat__go-roommates")!;
  const list = root.querySelector<HTMLElement>(".chat__list")!;
  const items = root.querySelector<HTMLUListElement>(".chat__items")!;
  const conversation = root.querySelector<HTMLElement>(".chat__conversation")!;
  const title = root.querySelector<HTMLElement>(".chat__title")!;
  const members = root.querySelector<HTMLElement>(".chat__members")!;
  const empty = root.querySelector<HTMLElement>(".chat__empty")!;
  const messageList = root.querySelector<HTMLOListElement>(".chat__messages")!;
  const form = root.querySelector<HTMLFormElement>(".chat__compose")!;
  const box = form.querySelector("textarea")!;
  const tabBadge = document.querySelector<HTMLElement>('[data-screen-tab="chat"] .tab-badge');

  let me: Me | null = null;
  let group: RoommateGroup | null = null;
  let groupLoaded = false;
  let messages: ChatMessage[] = [];
  let reads: Record<string, number> = {};
  let stopWatching: (() => void)[] = [];
  /** The open chat's messages, and how to stop watching them. */
  let watchingChat: { key: string; stop: () => void } | null = null;

  const openChat = (): ChatRef | null => (group ? { kind: "group", id: group.id } : null);

  const setStatus = (message: string, kind: "info" | "error" = "info") => {
    status.textContent = message;
    status.dataset.kind = kind;
  };

  async function attempt(action: () => Promise<void>): Promise<boolean> {
    try {
      await action();
      return true;
    } catch (error) {
      setStatus(`That didn't work: ${friendlyError(error)}`, "error");
      return false;
    }
  }

  function render(): void {
    signInButton.hidden = me !== null;
    roommatesButton.hidden = !me || !groupLoaded || group !== null;
    list.hidden = conversation.hidden = !me || !group;
    if (!me) {
      setStatus(SIGN_IN_REASON);
    } else if (groupLoaded && !group) {
      setStatus(NO_GROUP);
    } else if (status.textContent === SIGN_IN_REASON || status.textContent === NO_GROUP) {
      setStatus("");
    }
    renderList();
    renderMessages();
  }

  function unread(): number {
    const chat = openChat();
    return me && chat ? unreadCount(messages, reads[chatKey(chat)], me.uid) : 0;
  }

  function renderList(): void {
    const chat = openChat();
    if (!me || !group || !chat) {
      items.replaceChildren();
    } else {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "chat__item";
      button.setAttribute("aria-current", "true");
      const name = document.createElement("span");
      name.className = "chat__item-name";
      name.textContent = group.name;
      const preview = document.createElement("span");
      preview.className = "chat__item-preview";
      preview.textContent = messagePreview(messages.at(-1), me.uid);
      const count = document.createElement("span");
      count.className = "tab-badge chat__item-unread";
      count.hidden = unread() === 0;
      count.textContent = badgeText(unread());
      button.append(name, preview, count);
      item.append(button);
      items.replaceChildren(item);
    }
    if (tabBadge) {
      tabBadge.hidden = unread() === 0;
      tabBadge.textContent = badgeText(unread());
      tabBadge.setAttribute("aria-label", `${unread()} unread messages`);
    }
  }

  function renderMessages(): void {
    if (!me || !group) {
      messageList.replaceChildren();
      return;
    }
    const self = me;
    title.textContent = group.name;
    members.textContent = sortedMembers(group)
      .map((member) => member.username)
      .join(", ");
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
        row.append(meta, message.apartment ? apartmentCard(message.apartment) : messageText(message.text));
        if (mine) {
          const remove = document.createElement("button");
          remove.type = "button";
          remove.className = "link-button chat__delete";
          remove.textContent = "Delete";
          remove.setAttribute("aria-label", `Delete your message “${message.text.slice(0, 40)}”`);
          remove.addEventListener("click", () => {
            const chat = openChat();
            if (chat && confirm("Delete this message for everyone?")) {
              void attempt(() => services.deleteMessage(chat, message.id));
            }
          });
          meta.append(remove);
        }
        return row;
      }),
    );
    const newest = messages.at(-1);
    if (following || newest?.senderUid === self.uid) {
      messageList.scrollTop = messageList.scrollHeight;
    }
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

  /** While the chat is on screen, everything in it counts as read. */
  function markReadIfShowing(): void {
    const chat = openChat();
    if (!me || !chat || !options.isShowing() || document.visibilityState === "hidden") {
      return;
    }
    // The server's time on the newest message, so a message from someone with a fast clock isn't missed.
    const newest = messages.filter((message) => !message.pending).at(-1)?.sentAt;
    const key = chatKey(chat);
    if (newest === undefined || (reads[key] ?? -1) >= newest) {
      return;
    }
    reads = { ...reads, [key]: newest };
    renderList();
    void attempt(() => services.markRead(me!.uid, key, newest));
  }

  function watchMessagesOf(chat: ChatRef | null): void {
    const key = chat ? chatKey(chat) : null;
    if (watchingChat?.key === key) {
      return;
    }
    watchingChat?.stop();
    watchingChat = null;
    messages = [];
    if (chat && key) {
      const stop = services.watchMessages(
        chat,
        (latest) => {
          messages = latest;
          render();
          markReadIfShowing();
        },
        (error) => setStatus(listLoadError((error as { code?: string }).code, "messages"), "error"),
      );
      watchingChat = { key, stop };
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const chat = openChat();
    if (!me || !chat) {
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
    void attempt(() => services.send(chat, me!, text.trim())).then((sent) => {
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

  signInButton.addEventListener("click", () => options.askToSignIn(SIGN_IN_REASON));
  roommatesButton.addEventListener("click", () => options.openRoommates());
  options.onScreenChange(() => markReadIfShowing());
  document.addEventListener("visibilitychange", () => markReadIfShowing());

  options.watchAccount((state) => {
    for (const stop of stopWatching) {
      stop();
    }
    stopWatching = [];
    group = null;
    groupLoaded = false;
    reads = {};
    watchMessagesOf(null);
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
            watchMessagesOf(openChat());
            render();
            options.onCanShareChange();
          },
          onError,
        ),
        services.watchReads(
          me.uid,
          (latest) => {
            // Keep a newer read time this page just saved until the database catches up.
            reads = { ...latest, ...Object.fromEntries(Object.entries(reads).filter(([key, at]) => at > (latest[key] ?? -1))) };
            renderList();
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
    canShare: () => me !== null && group !== null,
    async share(apartment) {
      const chat = openChat();
      if (me && chat) {
        await services.shareApartment(chat, me, apartment);
      }
    },
  };
}

function badgeText(count: number): string {
  return count > 99 ? "99+" : String(count);
}
