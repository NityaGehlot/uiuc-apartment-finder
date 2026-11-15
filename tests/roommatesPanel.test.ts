// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountState } from "../src/accountService.ts";
import type { GroupInvite, Me, RoommateGroup, RoommatesServices } from "../src/roommates.ts";
import { setUpRoommatesPanel } from "../src/roommatesPanel.ts";

/**
 * Group ids are unique across tests: panels from earlier tests still listen for invite links, and
 * must not recognize a later test's group.
 */
let nextGroupId = 0;

/** A stand-in for Firestore that behaves like the real service, so two accounts can take turns. */
class FakeCloud implements RoommatesServices {
  groups = new Map<string, RoommateGroup>();
  invites = new Map<string, Map<string, GroupInvite>>();
  usernames: Record<string, string> = { nitya: "u1", alex: "u2", sam: "u3" };
  private groupWatchers: { uid: string; onChange: (group: RoommateGroup | null) => void }[] = [];
  private inviteWatchers: { uid: string; onChange: (invites: GroupInvite[]) => void }[] = [];

  private notify(): void {
    for (const watcher of this.groupWatchers) {
      watcher.onChange([...this.groups.values()].find((group) => group.memberUids.includes(watcher.uid)) ?? null);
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

  async getGroup(groupId: string) {
    return this.groups.get(groupId) ?? null;
  }

  async createGroup(me: Me, name: string) {
    const id = `Group${String(nextGroupId++).padStart(15, "0")}`;
    this.groups.set(id, { id, name: name.trim(), ownerUid: me.uid, memberUids: [me.uid], members: { [me.uid]: me.username }, invited: {}, createdAt: 1 });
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

  async sendInvite(group: RoommateGroup, me: Me, username: string) {
    const uid = this.usernames[username.trim().toLowerCase()];
    if (!uid) {
      return "no-such-user" as const;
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
  cloud = new FakeCloud();
  accountListeners = [];
  signedInUid = null;
  askToSignIn = vi.fn<(reason: string) => void>();
  // happy-dom has no confirm dialog; each test says how the person answers.
  window.confirm = () => true;
  setUpRoommatesPanel(panel(), {
    services: cloud,
    watchAccount: (listener) => accountListeners.push(listener),
    currentUserId: () => signedInUid,
    askToSignIn,
    pageAddress: () => "https://example.com/app/",
  });
});

describe("signed out", () => {
  it("asks you to sign in to make a group", async () => {
    await signOut();
    expect(status()).toBe("Sign in to make a group with your roommates and vote on apartments together.");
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
    expect(panel().querySelector<HTMLInputElement>(".roommates__link input")!.value).toBe(`https://example.com/app/#roommates/join/${group.id}`);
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

  it("shows who's in the group and joins it", async () => {
    const group = await createTestHouse();
    await signIn(people.alex);
    await openLink(group.id);
    expect(text(".roommates__join-text")).toEqual(["Join “Test house”? Nitya is in it."]);
    await click("Join group");
    expect(text(".roommates__member")).toEqual(["Nitya · owner", "alex (you)"]);
    expect(location.hash).toBe("#roommates");
  });

  it("asks you to sign in first when signed out", async () => {
    const group = await createTestHouse();
    await signOut();
    await openLink(group.id);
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

  it("says when you're already in a group, or the link doesn't work", async () => {
    const group = await createTestHouse();
    await signIn(people.alex);
    await submit(".roommates__create", "Other place");
    await openLink(group.id);
    expect(text(".roommates__join-text")).toEqual(["You're in “Other place”. Leave it first to join “Test house”."]);
    expect(button("Join group")!.hidden).toBe(true);

    await openLink("NoSuchGroup123456789");
    expect(text(".roommates__join-text")).toEqual(["This invite link doesn't work anymore. The group may have been deleted."]);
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
    expect(status()).toBe("Removed alex from the group.");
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
