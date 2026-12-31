import type { AccountState } from "./accountService.ts";

/** Someone the person blocked: they can't message them or invite them to groups. */
export interface BlockedPerson {
  uid: string;
  username: string;
}

/** What blocking needs from the database (src/blockingService.ts, or a stand-in in tests). */
export interface BlockingServices {
  /** Keeps a live view of who someone has blocked; returns a function that stops watching. */
  watchBlocked(uid: string, onChange: (people: BlockedPerson[]) => void, onError: (error: unknown) => void): () => void;
  /** Blocks someone, looking their account up by username when only that is known. */
  block(uid: string, person: { uid?: string; username: string }): Promise<void>;
  unblock(uid: string, blockedUid: string): Promise<void>;
}

/** The signed-in person's blocked list, shared by the Chat and Roommates tabs and the profile. */
export interface BlockList {
  /** Everyone they blocked, alphabetically. */
  people(): BlockedPerson[];
  /** False until the list arrives, so a blocked person's chat or invite never flashes up first. */
  isReady(): boolean;
  isBlocked(person: { uid?: string; username?: string }): boolean;
  block(person: { uid?: string; username: string }): Promise<void>;
  unblock(uid: string): Promise<void>;
  onChange(listener: () => void): void;
}

export interface BlockListOptions {
  services: BlockingServices;
  watchAccount: (onChange: (state: AccountState) => void) => void;
  currentUserId: () => string | null;
}

/** Create it before anything that reads it, so it hears about signing in and out first. */
export function createBlockList({ services, watchAccount, currentUserId }: BlockListOptions): BlockList {
  let people: BlockedPerson[] = [];
  let ready = false;
  let uid: string | null = null;
  let stopWatching = () => {};
  const listeners: (() => void)[] = [];

  const update = (latest: BlockedPerson[], isReady: boolean) => {
    people = [...latest].sort((a, b) => a.username.localeCompare(b.username, "en", { sensitivity: "base" }));
    ready = isReady;
    for (const listener of listeners) {
      listener();
    }
  };

  watchAccount((state) => {
    stopWatching();
    stopWatching = () => {};
    uid = state.status === "signed-in" ? currentUserId() : null;
    update([], false);
    if (uid) {
      // If it can't load, chats still show; the database keeps blocked people out either way.
      stopWatching = services.watchBlocked(uid, (latest) => update(latest, true), () => update([], true));
    }
  });

  return {
    people: () => people,
    isReady: () => ready,
    isBlocked: (person) =>
      people.some((each) => each.uid === person.uid || (person.username !== undefined && each.username.toLowerCase() === person.username.toLowerCase())),
    async block(person) {
      if (uid) {
        await services.block(uid, person);
      }
    },
    async unblock(blockedUid) {
      if (uid) {
        await services.unblock(uid, blockedUid);
      }
    },
    onChange: (listener) => listeners.push(listener),
  };
}

/** What Block asks first, the same wherever the button is. */
export function blockQuestion(username: string): string {
  return `Block ${username}? They won't be able to message you or invite you to groups.`;
}

export function blockedMessage(username: string): string {
  return `Blocked ${username}. To unblock them, open your profile.`;
}
