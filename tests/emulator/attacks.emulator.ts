/**
 * Someone who skips the app and writes to the database directly, trying to read, fake, or break other
 * people's things. Every attack here must be refused; the honest version beside it must work, so a
 * refusal means what it says. The first run (2026-12-30) got past the rules 18 times.
 */
import {
  addDoc,
  arrayUnion,
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
  doc,
  type Firestore,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { replyQuote } from "../../src/chat.ts";
import { createBlockingService } from "../../src/blockingService.ts";
import { createChatService } from "../../src/chatService.ts";
import type { Me } from "../../src/roommates.ts";
import { createRoommatesService } from "../../src/roommatesService.ts";
import { alex, closeBrowsers, databaseFor, denied, emptyDatabase, nitya, sam, signUp } from "./people.ts";

const GROUP = `g2${"A".repeat(20)}`;
const DAY = 24 * 60 * 60 * 1000;

let asNitya: Firestore;
let asAlex: Firestore;
let asSam: Firestore;
let signedOut: Firestore;

const newGroup = (owner: Me, name = "Test house") => ({ name, ownerUid: owner.uid, memberUids: [owner.uid], members: { [owner.uid]: owner.username }, invited: {}, createdAt: 1 });
const join = (database: Firestore, person: Me) =>
  updateDoc(doc(database, "groups", GROUP), { memberUids: arrayUnion(person.uid), [`members.${person.uid}`]: person.username, [`invited.${person.uid}`]: deleteField() });
const message = (sender: Me, text = "hi") => ({ senderUid: sender.uid, senderUsername: sender.username, text, sentAt: serverTimestamp() });
const groupMessages = (database: Firestore) => collection(database, "groups", GROUP, "messages");
const load = async (database: Firestore) => (await createRoommatesService(database).getGroup(GROUP))!;
const chatBetween = (first: Me, second: Me, createdAt = 1) => ({ memberUids: [first.uid, second.uid], members: { [first.uid]: first.username, [second.uid]: second.username }, createdAt });

/** Nitya's group with Alex in it and a private message; Sam is the stranger. */
beforeEach(async () => {
  await emptyDatabase();
  [asNitya, asAlex, asSam] = await Promise.all([signUp(nitya), signUp(alex), signUp(sam)]);
  signedOut = databaseFor(null);
  await setDoc(doc(asNitya, "groups", GROUP), newGroup(nitya));
  await join(asAlex, alex);
  await addDoc(groupMessages(asNitya), message(nitya, "the door code is private"));
});

afterAll(closeBrowsers);

describe("a stranger can't see private things", () => {
  it.each(["users/u1", "users/u1/savedBuildings/b1", "users/u1/classes/c1", "users/u1/settings/needs", "users/u1/settings/calendar", "users/u1/chatReads/c1", "users/u1/invites/g1"])(
    "%s: not to read, and not to delete",
    async (path) => {
      await denied(getDoc(doc(asSam, path)));
      await denied(deleteDoc(doc(asSam, path)));
    },
  );

  it("lists of people, groups, chats, messages, and shortlists", async () => {
    for (const path of ["users", "groups", "directChats", `groups/${GROUP}/messages`, `groups/${GROUP}/shortlist`]) {
      await denied(getDocs(collection(asSam, path)));
    }
    for (const name of ["messages", "shortlist", "savedBuildings", "classes", "invites"]) {
      await denied(getDocs(collectionGroup(asSam, name)));
    }
    await denied(getDocs(query(collection(asSam, "groups"), where("memberUids", "array-contains", nitya.uid))));
  });

  it("the full list of usernames, though one can be looked up", async () => {
    await denied(getDocs(collection(signedOut, "usernames")));
    await denied(getDocs(collection(asSam, "usernames")));
    expect((await getDoc(doc(signedOut, "usernames", "nitya"))).exists()).toBe(true);
  });

  it("whether two other people have a private chat", async () => {
    await setDoc(doc(asNitya, "directChats", "u1_u2"), chatBetween(nitya, alex));
    await denied(getDoc(doc(asSam, "directChats", "u1_u2")));
    await denied(getDoc(doc(asSam, "directChats", "u1_u8")));
    expect((await getDoc(doc(asSam, "directChats", "u1_u3"))).exists()).toBe(false);
  });
});

describe("nobody can use someone else's username", () => {
  const impostor: Me = { uid: "u9", username: "Nitya" };

  it("by making an account under it", async () => {
    await denied(setDoc(doc(databaseFor(impostor), "users", impostor.uid), { name: "x", username: "Nitya", createdAt: serverTimestamp() }));
    await denied(signUp({ uid: "u8", username: "NITYA" }));
  });

  it("by renaming themselves, or taking over its record", async () => {
    await denied(updateDoc(doc(asSam, "users", sam.uid), { username: "Nitya" }));
    await denied(setDoc(doc(asSam, "usernames", "nitya"), { uid: sam.uid }));
    await denied(deleteDoc(doc(asSam, "usernames", "nitya")));
    await denied(setDoc(doc(asSam, "usernames", "second_name"), { uid: sam.uid }));
  });
});

describe("someone removed from a group stays out", () => {
  beforeEach(async () => createRoommatesService(asNitya).removeMember(await load(asNitya), alex.uid));

  it("even with the old invite link, and can't see who's in it", async () => {
    await denied(join(asAlex, alex));
    await denied(getDoc(doc(asAlex, "groups", GROUP)));
    await denied(getDocs(groupMessages(asAlex)));
  });

  it("until someone invites them again, once", async () => {
    await createRoommatesService(asNitya).sendInvite(await load(asNitya), nitya, "alex");
    await createRoommatesService(asAlex).joinGroup(await load(asAlex), alex);
    expect((await load(asNitya)).memberUids).toEqual([nitya.uid, alex.uid]);
    // Leaving on their own is different from being removed: the link still works.
    await createRoommatesService(asAlex).leaveGroup(await load(asAlex), alex.uid);
    await createRoommatesService(asAlex).joinGroup(await load(asAlex), alex);
    expect((await load(asNitya)).memberUids).toEqual([nitya.uid, alex.uid]);
  });

  it("and the owner can't skip writing down who was removed", async () => {
    await createRoommatesService(asSam).joinGroup(await load(asSam), sam);
    await denied(updateDoc(doc(asNitya, "groups", GROUP), { memberUids: [nitya.uid], members: { u1: "Nitya" } }));
  });
});

describe("a group everyone has left", () => {
  beforeEach(async () => {
    await createRoommatesService(asAlex).leaveGroup(await load(asAlex), alex.uid);
    await createRoommatesService(asNitya).leaveGroup(await load(asNitya), nitya.uid);
  });

  it("is gone in the app, and can't be remade or joined to read its old chat", async () => {
    expect(await createRoommatesService(asAlex).getGroup(GROUP)).toBeNull();
    await denied(setDoc(doc(asAlex, "groups", GROUP), newGroup(alex)));
    await denied(join(asAlex, alex));
    await denied(deleteDoc(doc(asNitya, "groups", GROUP)));
    await denied(getDocs(groupMessages(asAlex)));
  });

  it("can't be remade under an old-style id either, whose group may have been deleted before this rule", async () => {
    await denied(setDoc(doc(asAlex, "groups", "B".repeat(20)), newGroup(alex)));
  });
});

describe("a member can't break the group for everyone", () => {
  it("with invites that aren't for real people", async () => {
    const group = doc(asAlex, "groups", GROUP);
    for (const invited of ["oops", [], { x: 5 }, { x: "x" }, { "a.1": "alex" }, { u3: "Nitya" }, { u3: "x".repeat(100_000) }]) {
      await denied(updateDoc(group, { invited }));
    }
    await createRoommatesService(asAlex).sendInvite(await load(asAlex), alex, "sam");
    expect((await load(asNitya)).invited).toEqual({ u3: "sam" });
    await createRoommatesService(asNitya).cancelInvite(await load(asNitya), sam.uid);
    expect((await load(asNitya)).invited).toEqual({});
  });

  it("by taking it over", async () => {
    const group = doc(asAlex, "groups", GROUP);
    await denied(updateDoc(group, { memberUids: ["u2"], members: { u2: "alex" }, ownerUid: "u2" }));
    await denied(updateDoc(group, { memberUids: arrayUnion("u3"), "members.u3": "sam" }));
    await denied(updateDoc(group, { removed: ["u1"] }));
    await denied(deleteDoc(group));
  });

  it("with shortlist entries nobody can vote on or remove", async () => {
    const item = { buildingId: "arbor: pine|1110;1110 1/2 arbor", name: "Pine", address: "", addedBy: alex.uid, addedByUsername: "alex", addedAt: 1, votes: {} };
    const shortlist = collection(asAlex, "groups", GROUP, "shortlist");
    const rightId = encodeURIComponent(item.buildingId);
    await denied(setDoc(doc(shortlist, "junk"), item));
    await denied(setDoc(doc(shortlist, rightId), { ...item, votes: "" }));
    await denied(setDoc(doc(shortlist, rightId), { ...item, votes: [] }));
    await denied(setDoc(doc(shortlist, rightId), { ...item, addedAt: 1e300 }));
    await setDoc(doc(shortlist, rightId), item);
  });
});

describe("invites and chats from strangers", () => {
  it("can't be sent without the group showing the invite, or from a group they're not in", async () => {
    const samsGroup = `g2${"S".repeat(20)}`;
    await setDoc(doc(asSam, "groups", samsGroup), newGroup(sam, "Any text"));
    await denied(setDoc(doc(asSam, "users", "u1", "invites", samsGroup), { groupName: "Any text", fromUsername: "sam", sentAt: 1 }));
    await denied(setDoc(doc(asSam, "users", "u8", "invites", GROUP), { groupName: "Test house", fromUsername: "sam", sentAt: 1 }));
  });

  it("can't be dated in the future to stay on top", async () => {
    await denied(setDoc(doc(asSam, "directChats", "u1_u3"), chatBetween(nitya, sam, 9e15)));
    await denied(setDoc(doc(asSam, "directChats", "u1_u3"), chatBetween(nitya, sam, Date.now() + 2 * DAY)));
    await setDoc(doc(asSam, "directChats", "u1_u3"), chatBetween(nitya, sam, Date.now()));
  });
});

describe("chat messages can't be faked", () => {
  it("in someone else's name, or by changing or deleting theirs", async () => {
    const original = await addDoc(groupMessages(asNitya), message(nitya));
    await denied(addDoc(groupMessages(asAlex), message(nitya)));
    await denied(addDoc(groupMessages(asAlex), { ...message(alex), senderUsername: "Nitya" }));
    await denied(updateDoc(doc(asAlex, original.path), { text: "changed" }));
    await denied(deleteDoc(doc(asAlex, original.path)));
  });

  it("by quoting words nobody said", async () => {
    const long = `I'll pay the deposit ${"and the rent ".repeat(10)}`;
    const original = await addDoc(groupMessages(asNitya), message(nitya, long));
    const reply = (quote: object) => addDoc(groupMessages(asAlex), { ...message(alex), replyTo: quote });
    const real = { id: original.id, senderUsername: "Nitya", preview: long.slice(0, 80) };
    await denied(reply({ ...real, id: "none" }));
    await denied(reply({ ...real, senderUsername: "sam" }));
    await denied(reply({ ...real, preview: "I'll pay everyone's rent" }));
    // Cutting a quote short can change what it means.
    await denied(reply({ ...real, preview: "I'll pay" }));
    await reply(real);
  });

  it("but honest quotes of emoji and shared apartments work, in both kinds of chat", async () => {
    await setDoc(doc(asNitya, "directChats", "u1_u2"), chatBetween(nitya, alex));
    const words = ["ok", "👍🏽🎉".repeat(40), `a${"🎉".repeat(60)}`, "é".repeat(100)];
    for (const chat of [{ kind: "group", id: GROUP }, { kind: "direct", id: "u1_u2" }] as const) {
      const nityas = createChatService(asNitya);
      for (const text of words) {
        await nityas.send(chat, nitya, text);
      }
      await nityas.shareApartment(chat, nitya, { id: "seven07", name: "Seven07", address: "707 S 4th St" });
      const sent = await getDocs(collection(asAlex, chat.kind === "group" ? "groups" : "directChats", chat.id, "messages"));
      for (const each of sent.docs) {
        const { sentAt: _, ...data } = each.data();
        await createChatService(asAlex).send(chat, alex, "reply", replyQuote({ ...data, id: each.id, sentAt: 1, pending: false } as Parameters<typeof replyQuote>[0]));
      }
    }
  });
});

describe("reviews", () => {
  const review = (buildingId: string, more = {}) => ({ buildingId, buildingKey: encodeURIComponent(buildingId), uid: sam.uid, username: "sam", rating: 1, text: "terrible place", createdAt: 1, updatedAt: 1, ...more });
  const place = (key: string, database = asSam) => doc(database, "reviews", `${key}__u3`);

  it("are one per person per apartment", async () => {
    await setDoc(place("seven07"), review("seven07"));
    await denied(setDoc(place("another"), review("seven07", { buildingKey: "another" })));
    const unusual = "arbor apartments: pine|1110;1110 1/2 a & b, c";
    await setDoc(place(encodeURIComponent(unusual)), review(unusual));
  });

  it("can't be dated in the future, given 6 stars, or changed by anyone else", async () => {
    await denied(setDoc(place("seven07"), review("seven07", { updatedAt: 1e300 })));
    await denied(setDoc(place("seven07"), review("seven07", { updatedAt: Date.now() + 2 * DAY })));
    await denied(setDoc(place("seven07"), review("seven07", { rating: 6 })));
    await denied(setDoc(place("seven07"), review("seven07", { username: "Nitya" })));
    await setDoc(place("seven07"), review("seven07"));
    await denied(updateDoc(place("seven07", asAlex), { text: "changed by alex" }));
    await denied(deleteDoc(place("seven07", asAlex)));
    await denied(setDoc(place("seven07", signedOut), review("seven07")));
  });
});

describe("someone you blocked", () => {
  const block = () => createBlockingService(asNitya).block(nitya.uid, { username: "sam" });
  const directChat = { kind: "direct", id: "u1_u3" } as const;

  it("can't message you or be messaged in a chat you had, until you unblock them", async () => {
    await createChatService(asSam).startDirectChat(sam, "nitya");
    await createChatService(asSam).send(directChat, sam, "before");
    await block();
    await denied(createChatService(asSam).send(directChat, sam, "let me in"));
    await denied(createChatService(asSam).shareApartment(directChat, sam, { id: "hub", name: "Hub", address: "" }));
    await denied(createChatService(asNitya).send(directChat, nitya, "hi"));
    await createBlockingService(asNitya).unblock(nitya.uid, sam.uid);
    await createChatService(asSam).send(directChat, sam, "after");
    expect((await getDocs(collection(asNitya, "directChats", "u1_u3", "messages"))).size).toBe(2);
  });

  it("can't start a chat with you or invite you to a group", async () => {
    await block();
    await denied(createChatService(asSam).startDirectChat(sam, "nitya"));
    const samsGroup = `g2${"S".repeat(20)}`;
    await setDoc(doc(asSam, "groups", samsGroup), newGroup(sam, "Sam's"));
    const group = (await createRoommatesService(asSam).getGroup(samsGroup))!;
    await denied(createRoommatesService(asSam).sendInvite(group, sam, "nitya"));
    // Everyone else still can.
    await createChatService(asAlex).startDirectChat(alex, "nitya");
  });

  it("can't see or undo it, and nobody can block in your name", async () => {
    await block();
    const entry = "users/u1/blocked/u3";
    expect((await getDoc(doc(asNitya, entry))).data()).toMatchObject({ username: "sam" });
    await denied(getDoc(doc(asSam, entry)));
    await denied(getDocs(collection(asSam, "users/u1/blocked")));
    await denied(getDocs(collectionGroup(asSam, "blocked")));
    await denied(deleteDoc(doc(asSam, entry)));
    await denied(setDoc(doc(asSam, "users/u1/blocked/u2"), { username: "alex", blockedAt: 1 }));
  });

  it("must be a real person, and not you", async () => {
    await denied(setDoc(doc(asNitya, "users/u1/blocked/u3"), { username: "alex", blockedAt: 1 }));
    await denied(setDoc(doc(asNitya, "users/u1/blocked/u1"), { username: "Nitya", blockedAt: 1 }));
    await denied(setDoc(doc(asNitya, "users/u1/blocked/u3"), { username: "sam", blockedAt: 1, note: "x" }));
  });
});
