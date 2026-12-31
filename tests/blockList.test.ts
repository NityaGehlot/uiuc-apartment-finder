// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import type { AccountState } from "../src/accountService.ts";
import { type BlockList, createBlockList } from "../src/blockList.ts";
import { setUpBlockedPeople } from "../src/blockedPeoplePanel.ts";
import { FakeBlocking } from "./fakeBlocking.ts";

let blocking: FakeBlocking;
let signedInUid: string | null;
let blockList: BlockList;
const accountListeners: ((state: AccountState) => void)[] = [];
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const section = () => document.querySelector<HTMLElement>("#blocked-people")!;
const names = () => [...section().querySelectorAll(".blocked-people__name")].map((each) => each.textContent);

async function signIn(uid: string | null): Promise<void> {
  signedInUid = uid;
  for (const listener of accountListeners) {
    listener(uid ? { status: "signed-in", profile: { name: uid, username: uid, email: "" } } : { status: "signed-out" });
  }
  await settle();
}

beforeEach(() => {
  document.body.innerHTML = `<section id="blocked-people" hidden><h3>Blocked people</h3><ul></ul><p role="status"></p></section>`;
  accountListeners.length = 0;
  blocking = new FakeBlocking();
  blockList = createBlockList({ services: blocking, watchAccount: (listener) => accountListeners.push(listener), currentUserId: () => signedInUid });
  setUpBlockedPeople(section(), blockList);
});

describe("your blocked list", () => {
  it("knows who you blocked, by account or by name in any capitals, and forgets them when you sign out", async () => {
    await signIn("u1");
    await blockList.block({ username: "sam" });
    expect(blockList.isBlocked({ uid: "u3" })).toBe(true);
    expect(blockList.isBlocked({ username: "SAM" })).toBe(true);
    expect(blockList.isBlocked({ uid: "u2" })).toBe(false);
    await signIn("u2");
    expect(blockList.isBlocked({ uid: "u3" })).toBe(false);
    await signIn("u1");
    expect(blockList.isBlocked({ uid: "u3" })).toBe(true);
    await signIn(null);
    expect(blockList.isBlocked({ uid: "u3" })).toBe(false);
  });

  it("isn't ready until it has loaded, so a blocked person's chat never flashes up", () => {
    signedInUid = "u1";
    accountListeners[0]({ status: "signed-in", profile: { name: "Nitya", username: "Nitya", email: "" } });
    expect(blockList.isReady()).toBe(false);
  });

  it("still lets chats show if it can't load", async () => {
    blocking.failToLoad = true;
    await signIn("u1");
    expect(blockList.isReady()).toBe(true);
  });

  it("shows in your profile, where Unblock takes someone off it", async () => {
    await signIn("u1");
    expect(section().hidden).toBe(true);
    await blockList.block({ uid: "u3", username: "sam" });
    await blockList.block({ uid: "u2", username: "alex" });
    expect(section().hidden).toBe(false);
    expect(names()).toEqual(["alex", "sam"]);
    const unblock = section().querySelector<HTMLButtonElement>("button")!;
    expect(unblock.getAttribute("aria-label")).toBe("Unblock alex");
    unblock.click();
    await settle();
    expect(names()).toEqual(["sam"]);
  });
});
