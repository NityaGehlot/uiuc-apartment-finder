import type { Firestore } from "firebase/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** One saved document as Firebase hands it over; `pending` until the database has confirmed it. */
interface FakeDoc {
  id: string;
  pending: boolean;
  data: Record<string, unknown>;
}

/** Sends a snapshot to the service the way Firebase does; `onlyConfirms` when nothing but `pending` changed. */
let send: (docs: FakeDoc[], onlyConfirms?: boolean) => void;

vi.mock("firebase/firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/firestore")>()),
  collection: () => ({}),
  query: () => ({}),
  where: () => ({}),
  onSnapshot: (_query: unknown, ...rest: unknown[]) => {
    const hearsConfirmations = (rest[0] as { includeMetadataChanges?: boolean }).includeMetadataChanges === true;
    const onNext = rest.find((each) => typeof each === "function") as (snapshot: unknown) => void;
    send = (docs, onlyConfirms = false) => {
      // Firebase stays quiet about a bare confirmation unless it was asked for.
      if (!onlyConfirms || hearsConfirmations) {
        onNext({ docs: docs.map(({ id, pending, data }) => ({ id, data: () => data, metadata: { hasPendingWrites: pending } })) });
      }
    };
    return () => {};
  },
}));

const { createRoommatesService } = await import("../src/roommatesService.ts");
const { createChatService } = await import("../src/chatService.ts");
const database = {} as Firestore;

describe("the group you're in", () => {
  const group = (pending: boolean, invited: Record<string, string> = {}): FakeDoc => ({
    id: "g1",
    pending,
    data: { name: "Fall 2027", ownerUid: "u1", memberUids: ["u1"], members: { u1: "alex" }, invited, createdAt: 1 },
  });
  let seen: (string | null)[];
  let invited: Record<string, string> | undefined;
  beforeEach(() => {
    seen = [];
    createRoommatesService(database).watchMyGroup("u1", (latest) => {
      seen.push(latest?.id ?? null);
      invited = latest?.invited;
    }, () => {});
  });

  it("shows up only once the database confirms you're in it, so its shortlist and chat can load", () => {
    send([]);
    send([group(true)]);
    expect(seen).not.toContain("g1");
    send([group(false)], true);
    expect(seen.at(-1)).toBe("g1");
  });

  it("shows changes right away once you're in it", () => {
    send([group(false)]);
    send([group(true, { u2: "sam" })]);
    expect(invited).toEqual({ u2: "sam" });
  });

  it("goes away right away when you leave, and waits again if you rejoin", () => {
    send([group(false)]);
    send([]);
    expect(seen.at(-1)).toBeNull();
    send([group(true)]);
    expect(seen.at(-1)).toBeNull();
    send([group(false)], true);
    expect(seen.at(-1)).toBe("g1");
  });
});

describe("your one-on-one chats", () => {
  const chat = (id: string, pending: boolean): FakeDoc => ({ id, pending, data: { memberUids: ["u1", "u2"], members: {}, createdAt: 1 } });

  it("lists a new chat only once it's confirmed, without hiding the others meanwhile", () => {
    let ids: string[] = [];
    createChatService(database).watchMyDirectChats("u1", (chats) => (ids = chats.map((each) => each.id)), () => {});
    send([chat("old", false)]);
    send([chat("old", true), chat("new", true)]);
    expect(ids).toEqual(["old"]);
    send([chat("old", false), chat("new", false)], true);
    expect(ids).toEqual(["old", "new"]);
  });
});
