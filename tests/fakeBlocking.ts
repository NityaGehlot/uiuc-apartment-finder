import type { BlockedPerson, BlockingServices } from "../src/blockList.ts";

/** A stand-in for Firestore's blocked lists, for the screen tests. */
export class FakeBlocking implements BlockingServices {
  lists = new Map<string, Map<string, BlockedPerson>>();
  failToLoad = false;
  private watchers: { uid: string; onChange: (people: BlockedPerson[]) => void }[] = [];
  private readonly accounts: Record<string, string> = { nitya: "u1", alex: "u2", sam: "u3" };

  private notify(): void {
    for (const { uid, onChange } of this.watchers) {
      onChange([...(this.lists.get(uid)?.values() ?? [])]);
    }
  }

  watchBlocked(uid: string, onChange: (people: BlockedPerson[]) => void, onError: (error: unknown) => void) {
    if (this.failToLoad) {
      queueMicrotask(() => onError(new Error("offline")));
      return () => {};
    }
    const watcher = { uid, onChange };
    this.watchers.push(watcher);
    queueMicrotask(() => this.notify());
    return () => (this.watchers = this.watchers.filter((each) => each !== watcher));
  }

  async block(uid: string, person: { uid?: string; username: string }) {
    const list = this.lists.get(uid) ?? new Map<string, BlockedPerson>();
    const blockedUid = person.uid ?? this.accounts[person.username.toLowerCase()];
    list.set(blockedUid, { uid: blockedUid, username: person.username });
    this.lists.set(uid, list);
    this.notify();
  }

  async unblock(uid: string, blockedUid: string) {
    this.lists.get(uid)?.delete(blockedUid);
    this.notify();
  }
}
