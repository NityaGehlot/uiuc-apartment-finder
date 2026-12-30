import { describe, expect, it } from "vitest";
import {
  groupIdFromHash,
  inviteLink,
  inviteProblem,
  MAX_GROUP_SIZE,
  type RoommateGroup,
  type ShortlistItem,
  shortlistDocId,
  shortlistScore,
  sortedMembers,
  sortShortlist,
  validateGroupName,
  voters,
} from "../src/roommates.ts";

const group: RoommateGroup = {
  id: "AbCdEfGhIjKlMnOpQrSt",
  name: "Test house",
  ownerUid: "u1",
  memberUids: ["u1", "u2"],
  members: { u1: "Nitya", u2: "alex" },
  invited: { u3: "sam" },
  createdAt: 1,
};

describe("validateGroupName", () => {
  it("needs a short name", () => {
    expect(validateGroupName("  ")).toBe("Give your group a name, like “Fall 2027 apartment”.");
    expect(validateGroupName("x".repeat(41))).toBe("Group names can be at most 40 characters.");
    expect(validateGroupName(" Test house ")).toBeNull();
  });
});

describe("inviteProblem", () => {
  it("explains what's wrong before looking anyone up", () => {
    expect(inviteProblem("", group, "u1")).toBe("Type your roommate's username.");
    expect(inviteProblem("a b", group, "u1")).toBe("Usernames are 3–20 letters, numbers, or underscores.");
    expect(inviteProblem("nitya", group, "u1")).toBe("That's you!");
    expect(inviteProblem("ALEX", group, "u1")).toBe("alex is already in the group.");
    expect(inviteProblem("Sam", group, "u1")).toBe("sam already has an invite.");
  });

  it("stops at the group size limit, counting people already invited", () => {
    const full: RoommateGroup = {
      ...group,
      memberUids: Array.from({ length: MAX_GROUP_SIZE - 1 }, (_, index) => `m${index}`),
      members: Object.fromEntries(Array.from({ length: MAX_GROUP_SIZE - 1 }, (_, index) => [`m${index}`, `member${index}`])),
      invited: { u9: "pat" },
    };
    expect(inviteProblem("jordan", full, "m0")).toBe(`Groups can have up to ${MAX_GROUP_SIZE} people, counting invites.`);
  });

  it("is fine for a new username", () => {
    expect(inviteProblem(" jordan_2 ", group, "u1")).toBeNull();
  });
});

describe("invite links", () => {
  it("opens the Roommates tab ready to join the group", () => {
    expect(inviteLink("https://example.com/app/", group.id)).toBe("https://example.com/app/#roommates/join/AbCdEfGhIjKlMnOpQrSt");
  });

  it("still reads a link that a chat app added characters to the end of", () => {
    for (const ending of [".", "/", ")", "?x=1", "!", ","]) {
      expect(groupIdFromHash(`#roommates/join/AbCdEfGhIjKlMnOpQrSt${ending}`)).toBe("AbCdEfGhIjKlMnOpQrSt");
    }
    expect(groupIdFromHash("#roommates/join/AbCdEfGhIjKlMnOpQrStX")).toBeNull();
  });

  it("reads the group back out of the link, and ignores anything else", () => {
    expect(groupIdFromHash("#roommates/join/AbCdEfGhIjKlMnOpQrSt")).toBe("AbCdEfGhIjKlMnOpQrSt");
    // Groups made since 2026-12-31 start with "g2".
    expect(groupIdFromHash("#roommates/join/g2AbCdEfGhIjKlMnOpQrSt.")).toBe("g2AbCdEfGhIjKlMnOpQrSt");
    expect(groupIdFromHash("#roommates")).toBeNull();
    expect(groupIdFromHash("#roommates/join/../../users")).toBeNull();
    expect(groupIdFromHash("#classes")).toBeNull();
  });
});

describe("sortedMembers", () => {
  it("lists the group's creator first, then everyone else alphabetically", () => {
    const bigger: RoommateGroup = { ...group, memberUids: ["u2", "u1", "u4"], members: { u1: "Nitya", u2: "zoe", u4: "alex" }, ownerUid: "u1" };
    expect(sortedMembers(bigger)).toEqual([
      { uid: "u1", username: "Nitya", isOwner: true },
      { uid: "u4", username: "alex", isOwner: false },
      { uid: "u2", username: "zoe", isOwner: false },
    ]);
  });
});

describe("the shared shortlist", () => {
  const item = (buildingId: string, votes: ShortlistItem["votes"], addedAt: number): ShortlistItem => ({
    buildingId,
    name: buildingId,
    address: "",
    addedBy: "u1",
    addedByUsername: "Nitya",
    addedAt,
    votes,
  });

  it("scores each apartment as thumbs up minus thumbs down", () => {
    expect(shortlistScore(item("a", { u1: 1, u2: 1, u3: -1 }, 1))).toBe(1);
    expect(shortlistScore(item("b", {}, 1))).toBe(0);
  });

  it("puts the group's favorite first, then the ones added earliest", () => {
    const sorted = sortShortlist([item("late", {}, 3), item("liked", { u1: 1, u2: 1 }, 2), item("early", {}, 1), item("disliked", { u1: -1 }, 0)]);
    expect(sorted.map((each) => each.buildingId)).toEqual(["liked", "early", "late", "disliked"]);
  });

  it("names who voted which way, by username", () => {
    expect(voters(item("a", { u2: 1, u1: 1, u3: -1 }, 1), group)).toEqual({ up: ["alex", "Nitya"], down: ["someone who left"] });
  });

  it("keeps one entry per apartment, with an id safe for the database", () => {
    expect(shortlistDocId("osm/way/123")).toBe("osm%2Fway%2F123");
  });
});
