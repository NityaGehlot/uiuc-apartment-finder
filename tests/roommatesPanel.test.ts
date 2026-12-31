// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountState } from "../src/accountService.ts";
import { type BlockList, createBlockList } from "../src/blockList.ts";
import { type GroupInvite, inviteLink, type JoinLink, type Me, type RoommateGroup, type RoommatesServices, type ShortlistItem } from "../src/roommates.ts";
import { type ShortlistAccess, setUpRoommatesPanel } from "../src/roommatesPanel.ts";
import { FakeBlocking } from "./fakeBlocking.ts";

/**
 * Group ids are unique across tests: panels from earlier tests still listen for invite links, and
 * must not recognize a later test's group.
 */
let nextGroupId = 0;

/** A stand-in for Firestore that behaves like the real service, so two accounts can take turns. */
class FakeCloud implements RoommatesServices {
  groups = new Map<string, RoommateGroup>();
  invites = new Map<string, Map<string, GroupInvite>>();
  /** Set to have the database refuse invites, as it does for someone who was blocked. */
  refuses = false;
  usernames: Record<string, string> = { nitya: "u1", alex: "u2", sam: "u3" };
  private groupWatchers: { uid: string; onChange: (group: RoommateGroup | null) => void }[] = [];
  private inviteWatchers: { uid: string; onChange: (invites: GroupInvite[]) => void }[] = [];
  /** Each group's shortlist, by group id, then building id. */
  shortlists = new Map<string, Map<string, ShortlistItem>>();
  private shortlistWatchers: { groupId: string; onChange: (items: ShortlistItem[]) => void }[] = [];

  private notify(): void {
    for (const watcher of this.groupWatchers) {
      watcher.onChange([...this.groups.values()].find((group) => group.memberUids.includes(watcher.uid)) ?? null);
    }
    for (const watcher of this.shortlistWatchers) {
      watcher.onChange(
        [...(this.shortlists.get(watcher.groupId)?.values() ?? [])].filter((item) => item.removedAt === undefined).map((item) => ({ ...item, votes: { ...item.votes } })),
      );
    }
    for (const watcher of this.inviteWatchers) {
      watcher.onChange([...(this.invites.get(watcher.uid)?.values() ?? [])]);
    }
  }

  watchMyGroup(uid: string, onChange: (group: RoommateGroup | null) => void) {
    const watcher = { uid, onChange };
    this.groupWatchers.push(watcher);
    queueMicrotask(() => this.notify());
    return () => (this.groupWatchers = this.groupWatchers.filter((each) => each !== watcher));
  }

  watchMyInvites(uid: string, onChange: (invites: GroupInvite[]) => void) {
    const watcher = { uid, onChange };
    this.inviteWatchers.push(watcher);
    queueMicrotask(() => this.notify());
    return () => (this.inviteWatchers = this.inviteWatchers.filter((each) => each !== watcher));
  }

  watchShortlist(groupId: string, onChange: (items: ShortlistItem[]) => void) {
    const watcher = { groupId, onChange };
    this.shortlistWatchers.push(watcher);
    queueMicrotask(() => this.notify());
    return () => (this.shortlistWatchers = this.shortlistWatchers.filter((each) => each !== watcher));
  }

  async addToShortlist(group: RoommateGroup, me: Me, apartment: { id: string; name: string; address: string }) {
    const list = this.shortlists.get(group.id) ?? new Map<string, ShortlistItem>();
    list.set(apartment.id, { buildingId: apartment.id, name: apartment.name, address: apartment.address, addedBy: me.uid, addedByUsername: me.username, addedAt: list.size + 1, votes: {} });
    this.shortlists.set(group.id, list);
    this.notify();
  }

  async vote(group: RoommateGroup, buildingId: string, uid: string, vote: 1 | -1 | 0) {
    const item = this.shortlists.get(group.id)!.get(buildingId)!;
    if (vote === 0) {
      delete item.votes[uid];
    } else {
      item.votes[uid] = vote;
    }
    this.notify();
  }

  private removals = 0;

  async removeFromShortlist(group: RoommateGroup, buildingId: string, uid: string) {
    const item = this.shortlists.get(group.id)!.get(buildingId)!;
    item.removedBy = uid;
    item.removedAt = ++this.removals;
    this.notify();
    return item.removedAt;
  }

  async undoRemove(group: RoommateGroup, buildingId: string) {
    const item = this.shortlists.get(group.id)!.get(buildingId)!;
    delete item.removedBy;
    delete item.removedAt;
    this.notify();
  }

  async finishRemoving(group: RoommateGroup, buildingId: string, removedAt: number) {
    const list = this.shortlists.get(group.id);
    if (list?.get(buildingId)?.removedAt === removedAt) {
      list.delete(buildingId);
    }
    this.notify();
  }

  async getGroup(groupId: string) {
    const group = this.groups.get(groupId);
    const uid = signedInUid;
    // The rules refuse someone the owner removed, until they're invited again.
    const hasLink = group?.linkCode ? this.opened.get(`${uid}/${groupId}`) === group.linkCode : !group?.removed?.length;
    if (uid && group && !group.memberUids.includes(uid) && !(uid in group.invited) && (group.removed?.includes(uid) || !hasLink)) {
      throw Object.assign(new Error("denied"), { code: "permission-denied" });
    }
    return group ?? null;
  }

  /** The link code each person last opened for a group, by "uid/group id". */
  private opened = new Map<string, string>();

  async openLink(link: JoinLink, uid: string) {
    if (link.code && this.groups.get(link.groupId)?.linkCode === link.code) {
      this.opened.set(`${uid}/${link.groupId}`, link.code);
    }
    return this.getGroup(link.groupId);
  }

  private codes = 0;

  async renewLink(group: RoommateGroup) {
    this.groups.set(group.id, { ...this.groups.get(group.id)!, linkCode: `Code${String(this.codes++).padStart(16, "0")}` });
    this.notify();
  }

  async createGroup(me: Me, name: string) {
    const id = `Group${String(nextGroupId++).padStart(15, "0")}`;
    this.groups.set(id, { id, name: name.trim(), ownerUid: me.uid, memberUids: [me.uid], members: { [me.uid]: me.username }, invited: {}, createdAt: 1, linkCode: "FirstCode00000000000" });
    this.notify();
  }

  async joinGroup(group: RoommateGroup, me: Me) {
    const stored = this.groups.get(group.id)!;
    const invited = { ...stored.invited };
    delete invited[me.uid];
    this.groups.set(group.id, { ...stored, memberUids: [...stored.memberUids, me.uid], members: { ...stored.members, [me.uid]: me.username }, invited });
    this.invites.get(me.uid)?.delete(group.id);
    this.notify();
  }

  async leaveGroup(group: RoommateGroup, uid: string) {
    const stored = this.groups.get(group.id)!;
    const memberUids = stored.memberUids.filter((each) => each !== uid);
    if (memberUids.length === 0) {
      this.groups.delete(group.id);
    } else {
      const members = { ...stored.members };
      delete members[uid];
      this.groups.set(group.id, { ...stored, memberUids, members, ownerUid: stored.ownerUid === uid ? memberUids[0] : stored.ownerUid });
    }
    this.notify();
  }

  async removeMember(group: RoommateGroup, uid: string) {
    await this.leaveGroup(group, uid);
    const stored = this.groups.get(group.id)!;
    this.groups.set(group.id, { ...stored, removed: [...(stored.removed ?? []), uid] });
    await this.renewLink(group);
  }

  async sendInvite(group: RoommateGroup, me: Me, username: string) {
    const uid = this.usernames[username.trim().toLowerCase()];
    if (!uid) {
      return "no-such-user" as const;
    }
    if (this.refuses) {
      throw Object.assign(new Error("denied"), { code: "permission-denied" });
    }
    const stored = this.groups.get(group.id)!;
    this.groups.set(group.id, { ...stored, invited: { ...stored.invited, [uid]: username.trim() } });
    const inbox = this.invites.get(uid) ?? new Map<string, GroupInvite>();
    inbox.set(group.id, { groupId: group.id, groupName: group.name, fromUsername: me.username, sentAt: 1 });
    this.invites.set(uid, inbox);
    this.notify();
    return "sent" as const;
  }

  async cancelInvite(group: RoommateGroup, uid: string) {
    const stored = this.groups.get(group.id)!;
    const invited = { ...stored.invited };
    delete invited[uid];
    this.groups.set(group.id, { ...stored, invited });
    this.invites.get(uid)?.delete(group.id);
    this.notify();
  }

  async declineInvite(uid: string, invite: GroupInvite) {
    this.invites.get(uid)?.delete(invite.groupId);
    const stored = this.groups.get(invite.groupId);
    if (stored) {
      const invited = { ...stored.invited };
      delete invited[uid];
      this.groups.set(stored.id, { ...stored, invited });
    }
    this.notify();
  }
}

const people = { nitya: { uid: "u1", username: "Nitya" }, alex: { uid: "u2", username: "alex" } };

let cloud: FakeCloud;
let accountListeners: ((state: AccountState) => void)[];
let signedInUid: string | null;
let shortlistIds: string[] = [];
let shownOnMap: string[] = [];
/** The apartments that got confetti, and whether the Roommates screen is open. */
let celebrated: string[] = [];
let showing = true;
let screenChanged: () => void = () => {};
let shortlistAccess: ShortlistAccess;
let blockList: BlockList;
let askToSignIn: ReturnType<typeof vi.fn<(reason: string) => void>>;

function signIn(person: Me): Promise<void> {
  signedInUid = person.uid;
  for (const listener of accountListeners) {
    listener({ status: "signed-in", profile: { name: person.username, username: person.username, email: "" } });
  }
  return settle();
}

function signOut(): Promise<void> {
  signedInUid = null;
  for (const listener of accountListeners) {
    listener({ status: "signed-out" });
  }
  return settle();
}

/** Lets the fake database's updates and the panel's awaits finish. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const panel = () => document.querySelector<HTMLElement>("#roommates-panel")!;
const status = () => panel().querySelector(".roommates__status")!.textContent;
const text = (selector: string) => [...panel().querySelectorAll(selector)].map((element) => element.textContent?.trim());
const button = (label: string) => [...panel().querySelectorAll("button")].find((each) => each.textContent?.trim() === label);
const badge = () => document.querySelector<HTMLElement>('[data-screen-tab="roommates"] .tab-badge')!;

async function submit(formSelector: string, value: string): Promise<void> {
  const form = panel().querySelector<HTMLFormElement>(formSelector)!;
  form.querySelector("input")!.value = value;
  form.requestSubmit();
  await settle();
}

async function click(label: string): Promise<void> {
  button(label)!.click();
  await settle();
}

async function createTestHouse(): Promise<RoommateGroup> {
  await signIn(people.nitya);
  await submit(".roommates__create", "Test house");
  return [...cloud.groups.values()][0];
}

beforeEach(() => {
  document.body.innerHTML = `<a data-screen-tab="roommates">Roommates <span class="tab-badge" hidden></span></a><div id="roommates-panel"></div>`;
  history.replaceState(null, "", "/");
  localStorage.clear();
  celebrated = [];
  showing = true;
  cloud = new FakeCloud();
  accountListeners = [];
  signedInUid = null;
  askToSignIn = vi.fn<(reason: string) => void>();
  // happy-dom has no confirm dialog; each test says how the person answers.
  window.confirm = () => true;
  blockList = createBlockList({ services: new FakeBlocking(), watchAccount: (listener) => accountListeners.push(listener), currentUserId: () => signedInUid });
  shortlistAccess = setUpRoommatesPanel(panel(), {
    services: cloud,
    blockList,
    watchAccount: (listener) => accountListeners.push(listener),
    currentUserId: () => signedInUid,
    askToSignIn,
    pageAddress: () => "https://example.com/app/",
    onShortlistChange: (ids) => (shortlistIds = ids),
    onShowApartment: (buildingId) => shownOnMap.push(buildingId),
    isShowing: () => showing,
    onScreenChange: (listener) => (screenChanged = listener),
    celebrate: (row) => celebrated.push(row.querySelector(".shortlist__name")!.textContent!),
  });
});

describe("signed out", () => {
  it("asks you to sign in to make a group", async () => {
    await signOut();
    expect(status()).toBe("Sign in to plan with your roommates.");
    await click("Sign in");
    expect(askToSignIn).toHaveBeenCalled();
  });
});

describe("making a group", () => {
  it("checks the name, then shows the group with you in it and its invite link", async () => {
    await signIn(people.nitya);
    await submit(".roommates__create", " ");
    expect(status()).toBe("Give your group a name, like “Fall 2027 apartment”.");

    const group = await createTestHouse();
    expect(text(".roommates__name")).toEqual(["Test house"]);
    expect(text(".roommates__member")).toEqual(["Nitya (you) · owner"]);
    expect(panel().querySelector<HTMLInputElement>(".roommates__link input")!.value).toBe(`https://example.com/app/#roommates/join/${group.id}/${group.linkCode}`);
    expect(status()).toBe("Made “Test house”. Invite your roommates by username below.");
  });
});

describe("inviting by username", () => {
  it("explains a username that won't work", async () => {
    await createTestHouse();
    await submit(".roommates__invite", "Nitya");
    expect(status()).toBe("That's you!");
    await submit(".roommates__invite", "bob");
    expect(status()).toBe("No one has the username “bob”. Check the spelling.");
  });

  it("sends the invite and lists it as waiting", async () => {
    await createTestHouse();
    await submit(".roommates__invite", "alex");
    expect(status()).toBe("Invited alex. They'll see it on their Roommates tab.");
    expect(text(".roommates__pending-name")).toEqual(["alex"]);
  });

  it("lets a member cancel an invite", async () => {
    await createTestHouse();
    await submit(".roommates__invite", "alex");
    await click("Cancel invite");
    expect(text(".roommates__pending-name")).toEqual([]);
    await signIn(people.alex);
    expect(text(".roommates__invite-card")).toEqual([]);
  });
});

describe("copying the invite link", () => {
  it("confirms on the button itself, darkening it for a moment instead of a message at the top", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn(async () => {}) }, configurable: true });
    await createTestHouse();
    const before = status();
    vi.useFakeTimers();
    try {
      button("Copy link")!.click();
      await vi.advanceTimersByTimeAsync(0);
      const copyButton = panel().querySelector<HTMLButtonElement>(".roommates__copy")!;
      expect(copyButton.classList.contains("is-copied")).toBe(true);
      expect(copyButton.textContent).toBe("Copied");
      expect(status()).toBe(before);
      await vi.advanceTimersByTimeAsync(2000);
      expect(copyButton.classList.contains("is-copied")).toBe(false);
      expect(copyButton.textContent).toBe("Copy link");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("getting an invite", () => {
  it("shows a badge on the tab and the invite, and accepting puts you in the group", async () => {
    await createTestHouse();
    await submit(".roommates__invite", "alex");
    await signIn(people.alex);
    expect(badge().hidden).toBe(false);
    expect(badge().textContent).toBe("1");
    expect(text(".roommates__invite-text")).toEqual(["Nitya invited you to “Test house”"]);

    await click("Accept");
    expect(badge().hidden).toBe(true);
    expect(text(".roommates__member")).toEqual(["Nitya · owner", "alex (you)"]);
    expect(status()).toBe("You joined “Test house”.");

    await signIn(people.nitya);
    expect(text(".roommates__member")).toEqual(["Nitya (you) · owner", "alex"]);
    expect(text(".roommates__pending-name")).toEqual([]);
  });

  it("can be declined", async () => {
    await createTestHouse();
    await submit(".roommates__invite", "alex");
    await signIn(people.alex);
    await click("Decline");
    expect(text(".roommates__invite-card")).toEqual([]);
    expect(badge().hidden).toBe(true);
    await signIn(people.nitya);
    expect(text(".roommates__pending-name")).toEqual([]);
  });

  it("asks you to leave your group first, since you can be in one at a time", async () => {
    await createTestHouse();
    await submit(".roommates__invite", "alex");
    await signIn(people.alex);
    await submit(".roommates__create", "Other place");
    await click("Accept");
    expect(status()).toBe("Leave “Other place” first. You can be in one group at a time.");
    expect(cloud.groups.size).toBe(2);
  });
});

describe("joining with the invite link", () => {
  async function openLink(groupId: string): Promise<void> {
    history.replaceState(null, "", `/#roommates/join/${groupId}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    await settle();
  }

  /** What follows #roommates/join/ in the group's link. */
  const linkTo = (group: RoommateGroup) => inviteLink("", group).replace("#roommates/join/", "");
  const DEAD_LINK = "This invite link doesn't work anymore. Ask someone in the group to invite you by username.";

  it("shows who's in the group and joins it", async () => {
    const group = await createTestHouse();
    await signIn(people.alex);
    await openLink(linkTo(group));
    expect(text(".roommates__join-text")).toEqual(["Join “Test house”? Nitya is in it."]);
    await click("Join group");
    expect(text(".roommates__member")).toEqual(["Nitya · owner", "alex (you)"]);
    expect(location.hash).toBe("#roommates");
  });

  it("asks you to sign in first when signed out", async () => {
    const group = await createTestHouse();
    await signOut();
    await openLink(linkTo(group));
    expect(status()).toBe("Sign in to join your roommates' group.");
  });

  it("says when a link was cut off, instead of showing nothing", async () => {
    await createTestHouse();
    await signIn(people.alex);
    history.replaceState(null, "", "/#roommates/join/AbCdEf");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    await settle();
    expect(text(".roommates__join-text")).toEqual(["This invite link isn't complete. Ask your roommate to send it again."]);
    expect(panel().querySelector<HTMLElement>(".roommates__join")!.hidden).toBe(false);
  });

  it("tells someone the owner removed that they need a new invite", async () => {
    const group = await createTestHouse();
    await cloud.joinGroup(group, people.alex);
    await cloud.removeMember(cloud.groups.get(group.id)!, people.alex.uid);
    await signIn(people.alex);
    await openLink(linkTo(group));
    expect(text(".roommates__join-text")).toEqual([DEAD_LINK]);
    expect(button("Join group")!.hidden).toBe(true);
  });

  it("stops working for everyone, even a new account, once someone is removed, and a new one takes its place", async () => {
    const group = await createTestHouse();
    await cloud.joinGroup(group, people.alex);
    await settle();
    const shownLink = () => panel().querySelector<HTMLInputElement>(".roommates__link input")!.value;
    const oldLink = shownLink();
    await click("Remove");
    expect(shownLink()).not.toBe(oldLink);

    const newAccount = { uid: "u9", username: "alex_again" };
    await signIn(newAccount);
    await openLink(linkTo(group));
    expect(text(".roommates__join-text")).toEqual([DEAD_LINK]);
    expect(button("Join group")!.hidden).toBe(true);
    await openLink(linkTo(cloud.groups.get(group.id)!));
    expect(button("Join group")!.hidden).toBe(false);
  });

  it("gets a code when a group from before codes has already removed someone", async () => {
    const group = await createTestHouse();
    const { linkCode: _, ...old } = group;
    cloud.groups.set(group.id, old);
    await signIn(people.nitya);
    expect(cloud.groups.get(group.id)!.linkCode).toBeUndefined();
    cloud.groups.set(group.id, { ...old, removed: ["u2"] });
    await signIn(people.nitya);
    expect(cloud.groups.get(group.id)!.linkCode).toHaveLength(20);
  });

  it("says when you're already in a group, or the link doesn't work", async () => {
    const group = await createTestHouse();
    await signIn(people.alex);
    await submit(".roommates__create", "Other place");
    await openLink(linkTo(group));
    expect(text(".roommates__join-text")).toEqual(["You're in “Other place”. Leave it first to join “Test house”."]);
    expect(button("Join group")!.hidden).toBe(true);

    await openLink("NoSuchGroup123456789");
    expect(text(".roommates__join-text")).toEqual([DEAD_LINK]);
  });
});

describe("leaving and removing", () => {
  async function nityaAndAlex(): Promise<void> {
    await createTestHouse();
    await submit(".roommates__invite", "alex");
    await signIn(people.alex);
    await click("Accept");
  }

  it("lets you leave after confirming", async () => {
    await nityaAndAlex();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await click("Leave group");
    expect(status()).toBe("You left “Test house”.");
    expect(panel().querySelector(".roommates__create")).not.toBeNull();
  });

  it("does nothing if you change your mind", async () => {
    await nityaAndAlex();
    vi.spyOn(window, "confirm").mockReturnValue(false);
    await click("Leave group");
    expect(text(".roommates__member")).toEqual(["Nitya · owner", "alex (you)"]);
  });

  it("lets only the owner remove someone", async () => {
    await nityaAndAlex();
    expect(button("Remove")).toBeUndefined();
    await signIn(people.nitya);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await click("Remove");
    expect(text(".roommates__member")).toEqual(["Nitya (you) · owner"]);
    expect(status()).toBe("Removed alex from the group. The old invite link doesn't work anymore.");
  });

  it("hands the group to someone else when its owner leaves", async () => {
    await nityaAndAlex();
    await signIn(people.nitya);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await click("Leave group");
    await signIn(people.alex);
    expect(text(".roommates__member")).toEqual(["alex (you) · owner"]);
  });
});

describe("the shared shortlist", () => {
  const seven07 = { id: "seven07", name: "Seven07", address: "707 S 4th St" };
  const hub = { id: "hub", name: "Hub on Campus", address: "1001 S Wright St" };

  async function groupWithAlex(): Promise<RoommateGroup> {
    await createTestHouse();
    await submit(".roommates__invite", "alex");
    await signIn(people.alex);
    await click("Accept");
    return [...cloud.groups.values()][0];
  }

  const rows = () => [...panel().querySelectorAll(".shortlist__item")];
  const names = () => rows().map((row) => row.querySelector(".shortlist__name")!.textContent);
  const row = (name: string) => rows().find((each) => each.querySelector(".shortlist__name")!.textContent === name)!;
  const clickIn = async (name: string, selector: string) => {
    row(name).querySelector<HTMLButtonElement>(selector)!.click();
    await settle();
  };

  it("says how to add apartments while it's empty", async () => {
    await groupWithAlex();
    expect(panel().querySelector(".shortlist__empty")!.textContent).toBe("No apartments yet. Open one on the map and click Add to group shortlist.");
  });

  it("shows what anyone in the group adds, to everyone", async () => {
    const group = await groupWithAlex();
    await cloud.addToShortlist(group, people.nitya, seven07);
    await cloud.addToShortlist(group, people.alex, hub);
    await settle();
    expect(names()).toEqual(["Seven07", "Hub on Campus"]);
    expect(row("Hub on Campus").querySelector(".shortlist__added")!.textContent).toBe("Added by alex");
    expect(shortlistIds).toEqual(["seven07", "hub"]);
  });

  it("counts votes, puts the favorite on top, and shows who voted", async () => {
    const group = await groupWithAlex();
    await cloud.addToShortlist(group, people.alex, hub);
    await cloud.addToShortlist(group, people.nitya, seven07);
    await settle();
    await clickIn("Seven07", ".shortlist__up");
    await signIn(people.nitya);
    await clickIn("Seven07", ".shortlist__up");
    expect(names()).toEqual(["Seven07", "Hub on Campus"]);
    expect(row("Seven07").querySelector(".shortlist__score")!.textContent).toBe("+2");
    expect(row("Seven07").querySelector(".shortlist__voters")!.textContent).toBe("alex, Nitya");
    expect(row("Seven07").querySelector(".shortlist__voters svg")!.getAttribute("data-icon")).toBe("thumb-up");
    // Your own vote shows as a filled thumb.
    expect(row("Seven07").querySelector(".shortlist__up svg")!.getAttribute("data-filled")).toBe("true");
    expect(row("Seven07").querySelector(".shortlist__up")!.getAttribute("aria-pressed")).toBe("true");
  });

  it("celebrates once when everyone gives an apartment a thumbs up", async () => {
    const group = await groupWithAlex();
    await cloud.addToShortlist(group, people.nitya, seven07);
    await settle();
    await clickIn("Seven07", ".shortlist__up");
    expect(celebrated).toEqual([]);
    await cloud.vote(group, "seven07", "u1", 1);
    expect(celebrated).toEqual(["Seven07"]);
    expect(status()).toBe("Everyone likes Seven07!");
    // Taking the vote back and giving it again doesn't play it again.
    await clickIn("Seven07", ".shortlist__up");
    await clickIn("Seven07", ".shortlist__up");
    expect(celebrated).toEqual(["Seven07"]);
  });

  it("saves the celebration until the Roommates screen is open", async () => {
    const group = await groupWithAlex();
    showing = false;
    await cloud.addToShortlist(group, people.nitya, seven07);
    await cloud.vote(group, "seven07", "u1", 1);
    await cloud.vote(group, "seven07", "u2", 1);
    expect(celebrated).toEqual([]);
    showing = true;
    screenChanged();
    expect(celebrated).toEqual(["Seven07"]);
  });

  it("takes back a vote when it's clicked again, and switches it the other way", async () => {
    const group = await groupWithAlex();
    await cloud.addToShortlist(group, people.nitya, seven07);
    await settle();
    await clickIn("Seven07", ".shortlist__up");
    await clickIn("Seven07", ".shortlist__up");
    expect(row("Seven07").querySelector(".shortlist__score")!.textContent).toBe("0");
    await clickIn("Seven07", ".shortlist__down");
    expect(row("Seven07").querySelector(".shortlist__score")!.textContent).toBe("−1");
    expect(row("Seven07").querySelector(".shortlist__voters")!.textContent).toBe("alex");
    expect(row("Seven07").querySelector(".shortlist__voters svg")!.getAttribute("data-icon")).toBe("thumb-down");
  });

  it("shows an apartment on the map", async () => {
    const group = await groupWithAlex();
    await cloud.addToShortlist(group, people.nitya, seven07);
    await settle();
    await clickIn("Seven07", ".shortlist__map");
    expect(shownOnMap).toEqual(["seven07"]);
  });

  it("lets whoever added an apartment, or the owner, remove it", async () => {
    const group = await groupWithAlex();
    await cloud.addToShortlist(group, people.nitya, seven07);
    await cloud.addToShortlist(group, people.alex, hub);
    await settle();
    expect(row("Seven07").querySelector(".shortlist__remove")).toBeNull();
    await clickIn("Hub on Campus", ".shortlist__remove");
    expect(names()).toEqual(["Seven07"]);
    await signIn(people.nitya);
    expect(row("Seven07").querySelector(".shortlist__remove")).not.toBeNull();
  });

  const undoBar = () => panel().querySelector<HTMLElement>(".shortlist__undo")!;
  const stored = (groupId: string, buildingId: string) => cloud.shortlists.get(groupId)?.get(buildingId);

  it("offers Undo after removing, which brings the apartment back with its votes", async () => {
    const group = await groupWithAlex();
    await cloud.addToShortlist(group, people.alex, hub);
    await settle();
    await clickIn("Hub on Campus", ".shortlist__up");
    await clickIn("Hub on Campus", ".shortlist__remove");
    expect(names()).toEqual([]);
    expect(shortlistIds).toEqual([]);
    expect(undoBar().hidden).toBe(false);
    expect(undoBar().textContent).toContain("Removed Hub on Campus.");
    await click("Undo");
    expect(names()).toEqual(["Hub on Campus"]);
    expect(row("Hub on Campus").querySelector(".shortlist__score")!.textContent).toBe("+1");
    expect(row("Hub on Campus").querySelector(".shortlist__added")!.textContent).toBe("Added by alex");
    expect(shortlistIds).toEqual(["hub"]);
    expect(undoBar().hidden).toBe(true);
  });

  it("keeps Undo for 15 seconds, then removes the apartment for good", async () => {
    const group = await groupWithAlex();
    await cloud.addToShortlist(group, people.alex, hub);
    await settle();
    vi.useFakeTimers();
    try {
      row("Hub on Campus").querySelector<HTMLButtonElement>(".shortlist__remove")!.click();
      await vi.advanceTimersByTimeAsync(14_000);
      expect(undoBar().hidden).toBe(false);
      expect(stored(group.id, "hub")).toBeDefined();
      await vi.advanceTimersByTimeAsync(1_500);
      expect(undoBar().hidden).toBe(true);
      expect(stored(group.id, "hub")).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("removes the first apartment for good when you remove a second, and offers Undo for the second", async () => {
    const group = await groupWithAlex();
    await cloud.addToShortlist(group, people.alex, hub);
    await cloud.addToShortlist(group, people.nitya, seven07);
    await signIn(people.nitya);
    await clickIn("Hub on Campus", ".shortlist__remove");
    await clickIn("Seven07", ".shortlist__remove");
    expect(stored(group.id, "hub")).toBeUndefined();
    expect(undoBar().textContent).toContain("Removed Seven07.");
    await click("Undo");
    expect(names()).toEqual(["Seven07"]);
  });

  it("keeps an apartment you add back from the map before Undo runs out", async () => {
    const group = await groupWithAlex();
    await cloud.addToShortlist(group, people.alex, hub);
    await settle();
    vi.useFakeTimers();
    try {
      row("Hub on Campus").querySelector<HTMLButtonElement>(".shortlist__remove")!.click();
      await vi.advanceTimersByTimeAsync(0);
      await shortlistAccess.add(hub);
      await vi.advanceTimersByTimeAsync(0);
      expect(undoBar().hidden).toBe(true);
      await vi.advanceTimersByTimeAsync(20_000);
      expect(names()).toEqual(["Hub on Campus"]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("blocking someone from an invite", () => {
  it("takes away every invite from them and the count on the tab, until you unblock them", async () => {
    const group = await createTestHouse();
    await submit(".roommates__invite", "alex");
    await signIn(people.alex);
    expect(badge().textContent).toBe("1");
    const asked = vi.spyOn(window, "confirm").mockReturnValue(true);
    await click("Block Nitya");
    expect(asked).toHaveBeenLastCalledWith("Block Nitya? They won't be able to message you or invite you to groups.");
    expect(text(".roommates__invite-card")).toEqual([]);
    expect(badge().hidden).toBe(true);
    expect(status()).toBe("Blocked Nitya. To unblock them, open your profile.");
    await blockList.unblock("u1");
    await settle();
    expect(text(".roommates__invite-text")).toEqual([`Nitya invited you to “${group.name}”`]);
  });

  it("only tells the blocked person the invite didn't go through", async () => {
    await createTestHouse();
    cloud.refuses = true;
    await submit(".roommates__invite", "alex");
    expect(status()).toBe("Couldn't invite alex.");
  });
});

describe("the group's building", () => {
  const home = () => panel().querySelector<HTMLElement>(".group-home")!;
  const lit = () => text(".group-home .roommates__member");
  const spare = () => [...panel().querySelectorAll<HTMLButtonElement>(".group-home__invite")];

  it("isn't there until someone signs in", async () => {
    await signOut();
    expect(home().hidden).toBe(true);
    await signIn(people.nitya);
    expect(home().hidden).toBe(false);
  });

  it("puts the name being typed on the building's sign, before there's a group", async () => {
    await signIn(people.nitya);
    const sign = home().querySelector(".group-home__preview")!;
    expect(sign.textContent).toBe("Your group");
    const input = panel().querySelector<HTMLInputElement>(".roommates__create input")!;
    input.value = "Fall 2027 apartment";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    expect(sign.textContent).toBe("Fall 2027 apartment");
    expect(spare()).toHaveLength(0);
  });

  it("lights a window for everyone who joined, and leaves one dark for someone invited", async () => {
    await createTestHouse();
    expect(lit()).toEqual(["Nitya (you) · owner"]);
    expect(spare()).toHaveLength(3);
    await submit(".roommates__invite", "alex");
    expect(lit()).toHaveLength(1);
    expect(text(".group-home .roommates__pending-name")).toEqual(["alex"]);
    expect(spare()).toHaveLength(2);
  });

  it("switches a window on when a roommate joins, but not for people already there", async () => {
    const group = await createTestHouse();
    expect(panel().querySelectorAll(".is-new")).toHaveLength(0);
    await cloud.joinGroup(group, people.alex);
    await settle();
    expect(text(".is-new .roommates__member")).toEqual(["alex"]);
    expect(status()).toBe("alex joined your group.");
  });

  it("always has a window to spare until the group is full, and grows with the group", async () => {
    let group = await createTestHouse();
    for (let count = 2; count <= 8; count++) {
      await cloud.joinGroup(group, { uid: `extra${count}`, username: `roommate_${count}` });
      group = cloud.groups.get(group.id)!;
    }
    await settle();
    expect(lit()).toHaveLength(8);
    expect(spare()).toHaveLength(0);
    await cloud.leaveGroup(group, "extra8");
    await settle();
    expect(spare()).toHaveLength(1);
  });

  it("opens the invite box from an empty window", async () => {
    await createTestHouse();
    spare()[0].click();
    expect(document.activeElement).toBe(panel().querySelector(".roommates__invite input"));
  });
});
