/**
 * The app's real database code against the real firestore.rules, in Firebase's local emulator (a copy
 * of Firestore on this computer, with made-up accounts; nothing touches the real project). Run with
 * `npm run test:firebase`, which starts the emulator first.
 */
import { deleteApp, type FirebaseApp, initializeApp } from "firebase/app";
import {
  addDoc,
  arrayUnion,
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  type Firestore,
  getDoc,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { NO_NEEDS } from "../../src/apartmentNeeds.ts";
import { accountCalendarStore } from "../../src/calendarService.ts";
import type { ImportedCalendar } from "../../src/weekCalendar.ts";
import { accountNeedsStore } from "../../src/needsService.ts";
import type { Me, RoommateGroup } from "../../src/roommates.ts";
import { createRoommatesService } from "../../src/roommatesService.ts";
import { type ChatMessage, type ChatRef, type DirectChat } from "../../src/chat.ts";
import { createChatService } from "../../src/chatService.ts";

const PROJECT = "demo-apartment-finder";
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080").split(":");

const nitya: Me = { uid: "u1", username: "Nitya" };
const alex: Me = { uid: "u2", username: "alex" };
const sam: Me = { uid: "u3", username: "sam" };

const apps: FirebaseApp[] = [];

/** A browser signed in as this person (or signed out), talking to the emulator. */
function databaseFor(person: Me | null): Firestore {
  const app = initializeApp({ projectId: PROJECT, apiKey: "emulator" }, `app-${apps.length}`);
  apps.push(app);
  const database = getFirestore(app);
  connectFirestoreEmulator(database, host, Number(port), person ? { mockUserToken: { sub: person.uid, user_id: person.uid } } : undefined);
  return database;
}

/** Makes an account's profile and username, the way signing up does (one batch, as the rules require). */
async function signUp(person: Me): Promise<Firestore> {
  const database = databaseFor(person);
  const batch = writeBatch(database);
  batch.set(doc(database, "users", person.uid), { name: person.username, username: person.username, createdAt: serverTimestamp() });
  batch.set(doc(database, "usernames", person.username.toLowerCase()), { uid: person.uid });
  await batch.commit();
  return database;
}

/** The rules must refuse this. */
async function denied(attempt: Promise<unknown>): Promise<void> {
  await expect(attempt).rejects.toMatchObject({ code: "permission-denied" });
}

async function groupOf(database: Firestore, person: Me): Promise<RoommateGroup | null> {
  const snapshot = await getDocs(query(collection(database, "groups"), where("memberUids", "array-contains", person.uid)));
  const first = snapshot.docs[0];
  return first ? ({ ...(first.data() as Omit<RoommateGroup, "id">), id: first.id } as RoommateGroup) : null;
}

let asNitya: Firestore;
let asAlex: Firestore;
let asSam: Firestore;

beforeEach(async () => {
  // Start every test with an empty database.
  await fetch(`http://${host}:${port}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: "DELETE" });
  [asNitya, asAlex, asSam] = await Promise.all([signUp(nitya), signUp(alex), signUp(sam)]);
});

afterAll(async () => {
  await Promise.all(apps.map((app) => deleteApp(app)));
});

describe("needs saved in your account", () => {
  const needs = { ...NO_NEEDS, minRentPerBed: 800, maxRentPerBed: 900, bedrooms: 2, maxWalkMinutes: 10 };

  it("come back in a different browser that has nothing saved", async () => {
    await accountNeedsStore(asNitya, nitya.uid).save(needs);
    const anotherBrowser = databaseFor(nitya);
    expect(await accountNeedsStore(anotherBrowser, nitya.uid).load()).toEqual(needs);
  });

  it("are empty for someone who hasn't saved any", async () => {
    expect(await accountNeedsStore(asAlex, alex.uid).load()).toBeNull();
  });

  it("can't be read or changed by anyone else, or while signed out", async () => {
    await accountNeedsStore(asNitya, nitya.uid).save(needs);
    await denied(accountNeedsStore(asAlex, nitya.uid).load());
    await denied(accountNeedsStore(asAlex, nitya.uid).save(NO_NEEDS));
    await denied(accountNeedsStore(databaseFor(null), nitya.uid).load());
  });

  it("refuse values that aren't needs", async () => {
    const needsDoc = doc(asNitya, "users", nitya.uid, "settings", "needs");
    await denied(setDoc(needsDoc, { ...needs, bedrooms: "two", updatedAt: 1 }));
    await denied(setDoc(needsDoc, { ...needs, walkTo: "anywhere", updatedAt: 1 }));
    await denied(setDoc(needsDoc, { ...needs, secret: "x", updatedAt: 1 }));
  });
});

describe("your imported Google Calendar", () => {
  const calendar: ImportedCalendar = {
    fileName: "nitya.ics",
    events: [{ uid: "a", title: "CS 124", location: "", start: "2026-09-15T13:00", end: "2026-09-15T13:50", allDay: false, skipped: [], repeat: { freq: "WEEKLY", interval: 1, days: ["TU"] } }],
  };

  it("comes back in another browser for the same account", async () => {
    await accountCalendarStore(asNitya, nitya.uid).save(calendar);
    expect(await accountCalendarStore(databaseFor(nitya), nitya.uid).load()).toMatchObject(calendar);
  });

  it("can't be read, replaced, or removed by anyone else", async () => {
    await accountCalendarStore(asNitya, nitya.uid).save(calendar);
    await denied(accountCalendarStore(asAlex, nitya.uid).load());
    await denied(accountCalendarStore(asAlex, nitya.uid).save({ fileName: "fake.ics", events: [] }));
    await denied(accountCalendarStore(asAlex, nitya.uid).remove());
    await denied(accountCalendarStore(databaseFor(null), nitya.uid).load());
  });

  it("can be removed by its owner", async () => {
    await accountCalendarStore(asNitya, nitya.uid).save(calendar);
    await accountCalendarStore(asNitya, nitya.uid).remove();
    expect(await accountCalendarStore(asNitya, nitya.uid).load()).toBeNull();
  });

  it("refuses anything that isn't a calendar", async () => {
    await denied(setDoc(doc(asNitya, "users", nitya.uid, "settings", "calendar"), { fileName: "x.ics", events: "not a list", importedAt: 1 }));
  });
});

describe("classes with their schedule", () => {
  const schedule = { title: "Calculus II", section: "EDE", crn: "46882", type: "Lecture", days: "TR", start: "10:00", end: "10:50", room: "144", semester: "Fall 2026" };
  const fields = { name: "MATH 231", buildingName: "Armory", latitude: 40.104, longitude: -88.236, addedAt: 1 };

  it("save with the dates the class begins and ends", async () => {
    await setDoc(doc(asNitya, "users", nitya.uid, "classes", "c1"), { ...fields, schedule: { ...schedule, startDate: "2026-08-24", endDate: "2026-12-09" } });
    expect((await getDoc(doc(asNitya, "users", nitya.uid, "classes", "c1"))).data()?.schedule.endDate).toBe("2026-12-09");
  });

  it("let dates be added to a class saved before dates were kept", async () => {
    const classDoc = doc(asNitya, "users", nitya.uid, "classes", "c3");
    await setDoc(classDoc, { ...fields, schedule });
    await updateDoc(classDoc, { "schedule.startDate": "2026-08-24", "schedule.endDate": "2026-12-09" });
    expect((await getDoc(classDoc)).data()?.schedule).toMatchObject({ startDate: "2026-08-24", endDate: "2026-12-09" });
  });

  it("refuse a date that isn't one", async () => {
    await denied(setDoc(doc(asNitya, "users", nitya.uid, "classes", "c2"), { ...fields, schedule: { ...schedule, startDate: "next week" } }));
  });
});

describe("roommate groups, with the app's own code", () => {
  const nityaApp = () => createRoommatesService(asNitya);
  const alexApp = () => createRoommatesService(asAlex);
  const samApp = () => createRoommatesService(asSam);

  async function testHouse(): Promise<RoommateGroup> {
    await nityaApp().createGroup(nitya, "Test house");
    return (await groupOf(asNitya, nitya))!;
  }

  it("make a group with you as its owner", async () => {
    const group = await testHouse();
    expect(group).toMatchObject({ name: "Test house", ownerUid: nitya.uid, memberUids: [nitya.uid], members: { u1: "Nitya" }, invited: {} });
  });

  it("invite by username, and accepting puts the roommate in the group", async () => {
    const group = await testHouse();
    expect(await nityaApp().sendInvite(group, nitya, "ALEX")).toBe("sent");
    expect(await nityaApp().sendInvite(group, nitya, "nobody")).toBe("no-such-user");

    const inbox = await getDocs(collection(asAlex, "users", alex.uid, "invites"));
    expect(inbox.docs.map((invite) => invite.data())).toEqual([{ groupName: "Test house", fromUsername: "Nitya", sentAt: expect.any(Number) }]);

    await alexApp().joinGroup((await alexApp().getGroup(group.id))!, alex);
    expect(await groupOf(asNitya, nitya)).toMatchObject({ memberUids: [nitya.uid, alex.uid], members: { u1: "Nitya", u2: "alex" }, invited: {} });
    expect((await getDocs(collection(asAlex, "users", alex.uid, "invites"))).size).toBe(0);
  });

  it("let a roommate decline, and a member cancel, an invite", async () => {
    const group = await testHouse();
    await nityaApp().sendInvite(group, nitya, "alex");
    await nityaApp().sendInvite(group, nitya, "sam");
    const [alexInvite] = (await getDocs(collection(asAlex, "users", alex.uid, "invites"))).docs;
    await alexApp().declineInvite(alex.uid, { ...(alexInvite.data() as { groupName: string; fromUsername: string; sentAt: number }), groupId: alexInvite.id });
    await nityaApp().cancelInvite((await groupOf(asNitya, nitya))!, sam.uid);
    expect((await groupOf(asNitya, nitya))!.invited).toEqual({});
    expect((await getDocs(collection(asSam, "users", sam.uid, "invites"))).size).toBe(0);
  });

  it("let anyone signed in join with the invite link", async () => {
    const group = await testHouse();
    await samApp().joinGroup((await samApp().getGroup(group.id))!, sam);
    expect((await groupOf(asNitya, nitya))!.memberUids).toEqual([nitya.uid, sam.uid]);
  });

  it("hand the group to someone else when its owner leaves, and delete it when the last person leaves", async () => {
    const group = await testHouse();
    await alexApp().joinGroup(group, alex);
    await nityaApp().leaveGroup((await groupOf(asNitya, nitya))!, nitya.uid);
    expect(await groupOf(asAlex, alex)).toMatchObject({ ownerUid: alex.uid, memberUids: [alex.uid], members: { u2: "alex" } });

    await alexApp().leaveGroup((await groupOf(asAlex, alex))!, alex.uid);
    expect(await alexApp().getGroup(group.id)).toBeNull();
  });

  it("let only the owner remove someone else", async () => {
    const group = await testHouse();
    await alexApp().joinGroup(group, alex);
    await samApp().joinGroup((await samApp().getGroup(group.id))!, sam);
    await denied(alexApp().leaveGroup((await groupOf(asAlex, alex))!, sam.uid));
    await nityaApp().leaveGroup((await groupOf(asNitya, nitya))!, sam.uid);
    expect((await groupOf(asNitya, nitya))!.memberUids).toEqual([nitya.uid, alex.uid]);
  });
});

describe("a group's shared shortlist", () => {
  const seven07 = { id: "seven07", name: "Seven07", address: "707 S 4th St" };

  async function testHouseWithAlex(): Promise<RoommateGroup> {
    await createRoommatesService(asNitya).createGroup(nitya, "Test house");
    const group = (await groupOf(asNitya, nitya))!;
    await createRoommatesService(asAlex).joinGroup(group, alex);
    return (await groupOf(asNitya, nitya))!;
  }

  const items = async (database: Firestore, groupId: string) => (await getDocs(collection(database, "groups", groupId, "shortlist"))).docs.map((item) => item.data());

  it("lets members add apartments and vote, each for themselves", async () => {
    const group = await testHouseWithAlex();
    await createRoommatesService(asNitya).addToShortlist(group, nitya, seven07);
    await createRoommatesService(asNitya).vote(group, "seven07", nitya.uid, 1);
    await createRoommatesService(asAlex).vote(group, "seven07", alex.uid, -1);
    await createRoommatesService(asAlex).vote(group, "seven07", alex.uid, 0);
    expect(await items(asAlex, group.id)).toEqual([expect.objectContaining({ name: "Seven07", addedByUsername: "Nitya", votes: { u1: 1 } })]);
  });

  it("keeps it private to the group", async () => {
    const group = await testHouseWithAlex();
    await createRoommatesService(asNitya).addToShortlist(group, nitya, seven07);
    await denied(items(asSam, group.id));
    await denied(createRoommatesService(asSam).addToShortlist(group, sam, { id: "hub", name: "Hub", address: "" }));
  });

  it("refuses votes for someone else, made-up votes, and adding under someone else's name", async () => {
    const group = await testHouseWithAlex();
    await createRoommatesService(asNitya).addToShortlist(group, nitya, seven07);
    await denied(createRoommatesService(asAlex).vote(group, "seven07", nitya.uid, -1));
    await denied(updateDoc(doc(asAlex, "groups", group.id, "shortlist", "seven07"), { [`votes.${alex.uid}`]: 5 }));
    await denied(updateDoc(doc(asAlex, "groups", group.id, "shortlist", "seven07"), { name: "Renamed" }));
    await denied(createRoommatesService(asAlex).addToShortlist(group, { uid: alex.uid, username: "Nitya" }, { id: "hub", name: "Hub", address: "" }));
  });

  const hub = { id: "hub", name: "Hub", address: "" };
  /** What the app shows, straight from the database: the shortlist without apartments someone just removed. */
  const shown = async (database: Firestore, groupId: string) => (await items(database, groupId)).filter((item) => !("removedAt" in item)).map((item) => item.name);

  it("lets only whoever added an apartment, or the owner, remove it", async () => {
    const group = await testHouseWithAlex();
    await createRoommatesService(asNitya).addToShortlist(group, nitya, seven07);
    await createRoommatesService(asAlex).addToShortlist(group, alex, hub);
    await denied(createRoommatesService(asAlex).removeFromShortlist(group, "seven07", alex.uid));
    await createRoommatesService(asAlex).removeFromShortlist(group, "hub", alex.uid);
    expect(await shown(asNitya, group.id)).toEqual(["Seven07"]);
    // The owner can remove one someone else added.
    await createRoommatesService(asAlex).undoRemove(group, "hub");
    await createRoommatesService(asNitya).removeFromShortlist(group, "hub", nitya.uid);
    expect(await shown(asAlex, group.id)).toEqual(["Seven07"]);
    // Nobody can hide one in someone else's name, or delete one they didn't add.
    await denied(updateDoc(doc(asAlex, "groups", group.id, "shortlist", "seven07"), { removedBy: nitya.uid, removedAt: 1 }));
    await denied(deleteDoc(doc(asAlex, "groups", group.id, "shortlist", "seven07")));
  });

  it("brings a removed apartment back exactly as it was, or deletes it for good", async () => {
    const group = await testHouseWithAlex();
    await createRoommatesService(asAlex).addToShortlist(group, alex, hub);
    await createRoommatesService(asNitya).vote(group, "hub", nitya.uid, 1);
    await createRoommatesService(asAlex).vote(group, "hub", alex.uid, 1);
    await createRoommatesService(asAlex).removeFromShortlist(group, "hub", alex.uid);
    expect(await shown(asNitya, group.id)).toEqual([]);
    await createRoommatesService(asAlex).undoRemove(group, "hub");
    expect(await items(asNitya, group.id)).toEqual([{ buildingId: "hub", name: "Hub", address: "", addedBy: alex.uid, addedByUsername: "alex", addedAt: expect.any(Number), votes: { u1: 1, u2: 1 } }]);
    await denied(createRoommatesService(asSam).undoRemove(group, "hub"));
    const again = await createRoommatesService(asAlex).removeFromShortlist(group, "hub", alex.uid);
    await createRoommatesService(asAlex).finishRemoving(group, "hub", again);
    expect(await items(asNitya, group.id)).toEqual([]);
  });

  it("starts an apartment fresh when someone adds it back, and the old removal leaves it alone", async () => {
    const group = await testHouseWithAlex();
    await createRoommatesService(asNitya).addToShortlist(group, nitya, seven07);
    await createRoommatesService(asNitya).vote(group, "seven07", nitya.uid, -1);
    const removedAt = await createRoommatesService(asNitya).removeFromShortlist(group, "seven07", nitya.uid);
    await createRoommatesService(asAlex).addToShortlist(group, alex, seven07);
    await createRoommatesService(asNitya).finishRemoving(group, "seven07", removedAt);
    expect(await items(asNitya, group.id)).toEqual([expect.objectContaining({ addedBy: alex.uid, votes: {} })]);
  });
});

describe("roommate groups refuse anything else", () => {
  async function testHouse(): Promise<RoommateGroup> {
    await createRoommatesService(asNitya).createGroup(nitya, "Test house");
    return (await groupOf(asNitya, nitya))!;
  }

  it("can't be made with someone else as owner, or under a fake username", async () => {
    const fields = { name: "Fake", memberUids: [alex.uid], members: { u2: "alex" }, invited: {}, createdAt: 1 };
    await denied(setDoc(doc(asNitya, "groups", "fake1"), { ...fields, ownerUid: alex.uid }));
    await denied(setDoc(doc(asNitya, "groups", "fake2"), { ...fields, ownerUid: nitya.uid, memberUids: [nitya.uid], members: { u1: "SomeoneElse" } }));
  });

  it("can't be joined under someone else's name, or for someone else", async () => {
    const group = await testHouse();
    const groupDoc = doc(asAlex, "groups", group.id);
    await denied(updateDoc(groupDoc, { memberUids: arrayUnion(alex.uid), [`members.${alex.uid}`]: "Nitya" }));
    await denied(updateDoc(groupDoc, { memberUids: arrayUnion(sam.uid), [`members.${sam.uid}`]: "sam" }));
  });

  it("can't be renamed or have its owner changed by a member", async () => {
    const group = await testHouse();
    await createRoommatesService(asAlex).joinGroup(group, alex);
    await denied(updateDoc(doc(asAlex, "groups", group.id), { name: "Alex's place" }));
    await denied(updateDoc(doc(asAlex, "groups", group.id), { ownerUid: alex.uid }));
  });

  it("can't be listed by people outside them", async () => {
    await testHouse();
    await denied(getDocs(collection(asSam, "groups")));
    expect((await getDocs(query(collection(asSam, "groups"), where("memberUids", "array-contains", sam.uid)))).size).toBe(0);
  });

  it("only let members send invites, with the group's real name and their own username", async () => {
    const group = await testHouse();
    const toAlex = doc(asSam, "users", alex.uid, "invites", group.id);
    await denied(setDoc(toAlex, { groupName: "Test house", fromUsername: "sam", sentAt: 1 }));
    await denied(setDoc(doc(asNitya, "users", alex.uid, "invites", group.id), { groupName: "Free pizza", fromUsername: "Nitya", sentAt: 1 }));
    await denied(setDoc(doc(asNitya, "users", alex.uid, "invites", group.id), { groupName: "Test house", fromUsername: "alex", sentAt: 1 }));
  });

  it("keep each person's invites private", async () => {
    const group = await testHouse();
    await createRoommatesService(asNitya).sendInvite(group, nitya, "alex");
    await denied(getDocs(collection(asSam, "users", alex.uid, "invites")));
    await denied(getDoc(doc(asSam, "users", alex.uid, "invites", group.id)));
  });

  it("stay the same when a member joins again (the link opened twice)", async () => {
    const group = await testHouse();
    await createRoommatesService(asNitya).joinGroup(group, nitya);
    expect(await groupOf(asNitya, nitya)).toMatchObject({ memberUids: [nitya.uid], members: { u1: "Nitya" } });
  });
});

describe("a group's chat", () => {
  async function testHouseWithAlex(): Promise<{ group: RoommateGroup; chat: ChatRef }> {
    await createRoommatesService(asNitya).createGroup(nitya, "Test house");
    const group = (await groupOf(asNitya, nitya))!;
    await createRoommatesService(asAlex).joinGroup(group, alex);
    return { group, chat: { kind: "group", id: group.id } };
  }

  /** The chat's messages as the app sees them, once this many have arrived from the server. */
  const messagesIn = (database: Firestore, chat: ChatRef, count: number) =>
    new Promise<ChatMessage[]>((resolve, reject) => {
      const stop = createChatService(database).watchMessages(
        chat,
        (messages) => {
          if (messages.length === count && messages.every((each) => !each.pending)) {
            stop();
            resolve(messages);
          }
        },
        reject,
      );
    });
  const messages = (database: Firestore, groupId: string) => collection(database, "groups", groupId, "messages");

  it("lets members send messages that everyone in the group reads, oldest first", async () => {
    const { chat } = await testHouseWithAlex();
    await createChatService(asNitya).send(chat, nitya, "hi");
    await createChatService(asAlex).send(chat, alex, "hey!");
    const seen = await messagesIn(asAlex, chat, 2);
    expect(seen.map((each) => [each.senderUsername, each.text])).toEqual([
      ["Nitya", "hi"],
      ["alex", "hey!"],
    ]);
    expect(seen[0].sentAt).toBeGreaterThan(Date.now() - 60_000);
  });

  it("keeps it private to the group", async () => {
    const { group, chat } = await testHouseWithAlex();
    await createChatService(asNitya).send(chat, nitya, "secret plans");
    await denied(getDocs(messages(asSam, group.id)));
    await denied(createChatService(asSam).send(chat, sam, "let me in"));
  });

  it("refuses messages in someone else's name, at a made-up time, too long, or with extra fields", async () => {
    const { group, chat } = await testHouseWithAlex();
    const real = { senderUid: alex.uid, senderUsername: "alex", text: "hi", sentAt: serverTimestamp() };
    await addDoc(messages(asAlex, group.id), real);
    await denied(addDoc(messages(asAlex, group.id), { ...real, senderUid: nitya.uid, senderUsername: "Nitya" }));
    await denied(addDoc(messages(asAlex, group.id), { ...real, senderUsername: "Nitya" }));
    await denied(addDoc(messages(asAlex, group.id), { ...real, sentAt: new Date(2020, 0, 1) }));
    await denied(addDoc(messages(asAlex, group.id), { ...real, text: "x".repeat(1001) }));
    await denied(addDoc(messages(asAlex, group.id), { ...real, text: "" }));
    await denied(addDoc(messages(asAlex, group.id), { ...real, pinned: true }));
    await denied(createChatService(asAlex).send(chat, { uid: alex.uid, username: "Nitya" }, "hi"));
  });

  it("lets members share an apartment as a card, and refuses a bad one", async () => {
    const { group, chat } = await testHouseWithAlex();
    const hub = { id: "hub", name: "Hub on Campus", address: "1001 S Wright St" };
    await createChatService(asNitya).shareApartment(chat, nitya, hub);
    const [shared] = await messagesIn(asAlex, chat, 1);
    expect(shared).toMatchObject({ senderUsername: "Nitya", text: "", apartment: hub });
    const card = { senderUid: alex.uid, senderUsername: "alex", text: "", sentAt: serverTimestamp() };
    await denied(addDoc(messages(asAlex, group.id), { ...card, apartment: { ...hub, website: "x" } }));
    await denied(addDoc(messages(asAlex, group.id), { ...card, apartment: { ...hub, name: "x".repeat(201) } }));
    await denied(addDoc(messages(asAlex, group.id), { ...card, apartment: { ...hub, id: 5 } }));
    await denied(addDoc(messages(asSam, group.id), { ...card, senderUid: sam.uid, senderUsername: "sam", apartment: hub }));
  });

  it("keeps a reply's quote of the original, and refuses a bad one", async () => {
    const { group, chat } = await testHouseWithAlex();
    await createChatService(asNitya).send(chat, nitya, "tour at 5?");
    const [original] = await messagesIn(asAlex, chat, 1);
    await createChatService(asAlex).send(chat, alex, "yes", { id: original.id, senderUsername: "Nitya", preview: "tour at 5?" });
    const [, reply] = await messagesIn(asNitya, chat, 2);
    expect(reply.replyTo).toEqual({ id: original.id, senderUsername: "Nitya", preview: "tour at 5?" });
    const message = { senderUid: alex.uid, senderUsername: "alex", text: "hi", sentAt: serverTimestamp() };
    await denied(addDoc(messages(asAlex, group.id), { ...message, replyTo: { id: original.id, senderUsername: "Nitya", preview: "x".repeat(201) } }));
    await denied(addDoc(messages(asAlex, group.id), { ...message, replyTo: { id: original.id, senderUsername: "Nitya", preview: "ok", extra: true } }));
  });

  it("lets only the sender delete a message, and nobody edit one", async () => {
    const { group, chat } = await testHouseWithAlex();
    await createChatService(asNitya).send(chat, nitya, "mine");
    const [sent] = await messagesIn(asNitya, chat, 1);
    await denied(createChatService(asAlex).deleteMessage(chat, sent.id));
    await denied(updateDoc(doc(messages(asNitya, group.id), sent.id), { text: "edited" }));
    await createChatService(asNitya).deleteMessage(chat, sent.id);
    expect((await getDocs(messages(asAlex, group.id))).size).toBe(0);
  });

  it("remembers when each person last read a chat, privately", async () => {
    await createChatService(asNitya).markRead(nitya.uid, "group_x", 5);
    const reads = await new Promise<Record<string, number>>((resolve, reject) => {
      const stop = createChatService(asNitya).watchReads(
        nitya.uid,
        (latest) => {
          if (latest.group_x) {
            stop();
            resolve(latest);
          }
        },
        reject,
      );
    });
    expect(reads).toEqual({ group_x: 5 });
    await denied(createChatService(asAlex).markRead(nitya.uid, "group_x", 9));
    await denied(getDocs(collection(asAlex, "users", nitya.uid, "chatReads")));
  });
});

describe("one-on-one chats", () => {
  /** The chats someone sees in their list, once the server has them. */
  const chatsOf = (database: Firestore, person: Me, count: number) =>
    new Promise<DirectChat[]>((resolve, reject) => {
      const stop = createChatService(database).watchMyDirectChats(
        person.uid,
        (chats) => {
          if (chats.length === count) {
            stop();
            resolve(chats);
          }
        },
        reject,
      );
    });
  const directMessages = (database: Firestore, id: string) => collection(database, "directChats", id, "messages");

  it("starts a chat by username, kept for both people, with messages only they can read", async () => {
    const started = await createChatService(asNitya).startDirectChat(nitya, "Alex");
    expect(started).toMatchObject({ id: "u1_u2", memberUids: ["u1", "u2"], members: { u1: "Nitya", u2: "Alex" } });
    // Alex's own app sets the exact spelling of their name, and only theirs.
    await createChatService(asAlex).useMyExactName(started as DirectChat, alex);
    await denied(updateDoc(doc(asAlex, "directChats", "u1_u2"), { "members.u1": "nitya" }));
    await denied(updateDoc(doc(asAlex, "directChats", "u1_u2"), { "members.u2": "notalex" }));
    expect((await getDoc(doc(asNitya, "directChats", "u1_u2"))).data()!.members).toEqual({ u1: "Nitya", u2: "alex" });
    const chat: ChatRef = { kind: "direct", id: "u1_u2" };
    await createChatService(asNitya).send(chat, nitya, "hi alex");
    await createChatService(asAlex).send(chat, alex, "hey!");
    expect((await chatsOf(asAlex, alex, 1)).map((each) => each.id)).toEqual(["u1_u2"]);
    expect((await getDocs(directMessages(asAlex, "u1_u2"))).docs.map((message) => message.data().text).sort()).toEqual(["hey!", "hi alex"]);
    await denied(getDocs(directMessages(asSam, "u1_u2")));
    await denied(getDoc(doc(asSam, "directChats", "u1_u2")));
    await denied(createChatService(asSam).send(chat, sam, "let me in"));
  });

  it("opens the same chat when either person starts it again", async () => {
    await createChatService(asNitya).startDirectChat(nitya, "alex");
    expect(await createChatService(asAlex).startDirectChat(alex, "nitya")).toMatchObject({ id: "u1_u2" });
    expect(await createChatService(asNitya).startDirectChat(nitya, "nobody")).toBe("no-such-user");
  });

  it("refuses chats for other people, under fake names, or with a third person", async () => {
    const fields = { createdAt: 1 };
    await denied(setDoc(doc(asSam, "directChats", "u1_u2"), { ...fields, memberUids: ["u1", "u2"], members: { u1: "Nitya", u2: "alex" } }));
    await denied(setDoc(doc(asNitya, "directChats", "u1_u2"), { ...fields, memberUids: ["u1", "u2"], members: { u1: "Nitya", u2: "Totally alex" } }));
    await denied(setDoc(doc(asNitya, "directChats", "u2_u1"), { ...fields, memberUids: ["u2", "u1"], members: { u1: "Nitya", u2: "alex" } }));
    await denied(setDoc(doc(asNitya, "directChats", "u1_u2"), { ...fields, memberUids: ["u1", "u2", "u3"], members: { u1: "Nitya", u2: "alex", u3: "sam" } }));
    await createChatService(asNitya).startDirectChat(nitya, "alex");
    await denied(updateDoc(doc(asNitya, "directChats", "u1_u2"), { members: { u1: "Nitya", u2: "someone" } }));
  });
});

describe("a saved apartment's own costs", () => {
  const saved = (database: Firestore) => doc(database, "users", nitya.uid, "savedBuildings", "seven07");
  const entry = { buildingId: "seven07", name: "Seven07", address: "707 S 4th St", savedAt: 1 };
  const costs = { included: ["internet"], amounts: { electric: 40 }, parking: 60, monthlyFees: 0, oneTimeFees: 300, leaseMonths: 12 };

  it("are kept with it, for only that person", async () => {
    await setDoc(saved(asNitya), entry);
    await updateDoc(saved(asNitya), { costs });
    expect((await getDoc(saved(asNitya))).data()!.costs).toEqual(costs);
    await denied(getDoc(saved(asAlex)));
    await denied(updateDoc(saved(asAlex), { costs }));
  });

  it("refuses costs that don't make sense", async () => {
    await setDoc(saved(asNitya), entry);
    await denied(updateDoc(saved(asNitya), { costs: { ...costs, parking: -5 } }));
    await denied(updateDoc(saved(asNitya), { costs: { ...costs, leaseMonths: 0 } }));
    await denied(updateDoc(saved(asNitya), { costs: { ...costs, included: ["pool"] } }));
    await denied(updateDoc(saved(asNitya), { costs: { ...costs, tip: 5 } }));
  });
});
