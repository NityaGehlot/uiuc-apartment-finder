import { isTooLong } from "./characters.ts";

/**
 * Roommate groups: a few people who are looking for an apartment together. Someone makes a group and
 * invites the others by username or with a link; together they keep a shortlist and vote on it.
 * Stored in Firestore at groups/{id}, with each person's invites at users/{uid}/invites/{group id}
 * (firestore.rules checks who may do what).
 */
export interface RoommateGroup {
  id: string;
  name: string;
  /** Who can remove people; passes to another member if they leave. */
  ownerUid: string;
  memberUids: string[];
  /** Each member's username, by account id. */
  members: Record<string, string>;
  /** People invited but not in yet: username by account id. */
  invited: Record<string, string>;
  createdAt: number;
  /** Account ids of people the owner removed: they need a new invite to come back, even with the link. */
  removed?: string[];
  /** The secret in the group's invite link, changed whenever someone is removed. Missing in a group from before 2026-12-31 that never removed anyone. */
  linkCode?: string;
}

/** What an invite link says: the group, and its secret code (null in a link from before codes). */
export interface JoinLink {
  groupId: string;
  code: string | null;
}

/** An invite waiting in someone's Roommates tab. */
export interface GroupInvite {
  groupId: string;
  groupName: string;
  fromUsername: string;
  sentAt: number;
}

/** An apartment on a group's shared shortlist, with each member's vote. */
export interface ShortlistItem {
  buildingId: string;
  name: string;
  address: string;
  addedBy: string;
  addedByUsername: string;
  addedAt: number;
  /** 1 for 👍 and -1 for 👎, by account id; no entry means no vote. */
  votes: Record<string, 1 | -1>;
  /** Set while someone's Undo is still open: the apartment is hidden but kept, votes and all. */
  removedBy?: string;
  removedAt?: number;
}

/** The signed-in person, as the group sees them. */
export interface Me {
  uid: string;
  username: string;
}

/** What the Roommates tab needs from the database (src/roommatesService.ts, or a stand-in in tests). */
export interface RoommatesServices {
  /** Keeps a live view of the group someone is in, or null; returns a function that stops watching. */
  watchMyGroup(uid: string, onChange: (group: RoommateGroup | null) => void, onError: (error: unknown) => void): () => void;
  /** Keeps a live view of someone's waiting invites. */
  watchMyInvites(uid: string, onChange: (invites: GroupInvite[]) => void, onError: (error: unknown) => void): () => void;
  /** Shows the database an invite link's code, then returns its group, or null when it no longer exists; refused when the link is out of date or they were removed. */
  openLink(link: JoinLink, uid: string): Promise<RoommateGroup | null>;
  /** A group someone is invited to or in, or null when it no longer exists. */
  getGroup(groupId: string): Promise<RoommateGroup | null>;
  createGroup(me: Me, name: string): Promise<void>;
  /** Joins a group (from a link or an invite), clearing any invite to it. */
  joinGroup(group: RoommateGroup, me: Me): Promise<void>;
  /** Someone leaves a group themselves. */
  leaveGroup(group: RoommateGroup, uid: string): Promise<void>;
  /** The owner removes someone, who then needs a new invite to come back; the group's link changes. */
  removeMember(group: RoommateGroup, uid: string): Promise<void>;
  /** Gives a group from before link codes its first one. */
  renewLink(group: RoommateGroup): Promise<void>;
  sendInvite(group: RoommateGroup, me: Me, username: string): Promise<"sent" | "no-such-user">;
  cancelInvite(group: RoommateGroup, uid: string): Promise<void>;
  declineInvite(uid: string, invite: GroupInvite): Promise<void>;
  /** Keeps a live view of a group's shortlist. */
  watchShortlist(groupId: string, onChange: (items: ShortlistItem[]) => void, onError: (error: unknown) => void): () => void;
  addToShortlist(group: RoommateGroup, me: Me, apartment: { id: string; name: string; address: string }): Promise<void>;
  /** Sets someone's vote: 1 (👍), -1 (👎), or 0 to take it back. */
  vote(group: RoommateGroup, buildingId: string, uid: string, vote: 1 | -1 | 0): Promise<void>;
  /** Hides an apartment from the shortlist, keeping it so Undo can bring it back; returns when it was hidden. */
  removeFromShortlist(group: RoommateGroup, buildingId: string, uid: string): Promise<number>;
  /** Brings a hidden apartment back exactly as it was. */
  undoRemove(group: RoommateGroup, buildingId: string): Promise<void>;
  /** Deletes a hidden apartment for good, unless it was brought back or added again since that removal. */
  finishRemoving(group: RoommateGroup, buildingId: string, removedAt: number): Promise<void>;
}

/** Enough for most apartments, and keeps the shortlist's votes readable. */
export const MAX_GROUP_SIZE = 8;
export const MAX_GROUP_NAME_LENGTH = 40;
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;
/**
 * A group's id ("g2" and 20 letters and numbers, or just the 20 for a group made before 2026-12-31),
 * then "/" and its 20-character code, if it has one. Chat apps sometimes add a character to the end of
 * a link (a period, slash, or bracket), so anything after that isn't a letter or number is ignored.
 */
const JOIN_PATTERN = /^((?:g2)?[A-Za-z0-9]{20})(?:\/([A-Za-z0-9]{20}))?(?:(?:[^A-Za-z0-9/]|\/(?![A-Za-z0-9])).*)?$/;
const JOIN_PREFIX = "#roommates/join/";

export function validateGroupName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) {
    return "Give your group a name, like “Fall 2027 apartment”.";
  }
  if (isTooLong(trimmed, MAX_GROUP_NAME_LENGTH)) {
    return `Group names can be at most ${MAX_GROUP_NAME_LENGTH} characters.`;
  }
  return null;
}

/** Explains why a username can't be invited, before looking it up, or null when it's worth trying. */
export function inviteProblem(typed: string, group: RoommateGroup, myUid: string): string | null {
  const username = typed.trim();
  if (!username) {
    return "Type your roommate's username.";
  }
  if (!USERNAME_PATTERN.test(username)) {
    return "Usernames are 3–20 letters, numbers, or underscores.";
  }
  const key = username.toLowerCase();
  const sameName = (name: string) => name.toLowerCase() === key;
  if (sameName(group.members[myUid] ?? "")) {
    return "That's you!";
  }
  const member = Object.values(group.members).find(sameName);
  if (member) {
    return `${member} is already in the group.`;
  }
  const invited = Object.values(group.invited).find(sameName);
  if (invited) {
    return `${invited} already has an invite.`;
  }
  if (group.memberUids.length + Object.keys(group.invited).length >= MAX_GROUP_SIZE) {
    return `Groups can have up to ${MAX_GROUP_SIZE} people, counting invites.`;
  }
  return null;
}

/** The link that opens the Roommates tab ready to join the group. */
export function inviteLink(pageAddress: string, group: Pick<RoommateGroup, "id" | "linkCode">): string {
  return `${pageAddress}${JOIN_PREFIX}${group.id}${group.linkCode ? `/${group.linkCode}` : ""}`;
}

/** Whether the address is an invite link, even a damaged one. */
export function isInviteLink(hash: string): boolean {
  return hash.startsWith(JOIN_PREFIX);
}

/** What an invite link says, or null when the address isn't one or part of it is cut off. */
export function joinLinkFromHash(hash: string): JoinLink | null {
  const match = isInviteLink(hash) ? JOIN_PATTERN.exec(hash.slice(JOIN_PREFIX.length)) : null;
  return match && { groupId: match[1], code: match[2] ?? null };
}

/** The group's members with its owner first, then alphabetically. */
export function sortedMembers(group: RoommateGroup): { uid: string; username: string; isOwner: boolean }[] {
  return group.memberUids
    .map((uid) => ({ uid, username: group.members[uid] ?? "", isOwner: uid === group.ownerUid }))
    .sort((a, b) => Number(b.isOwner) - Number(a.isOwner) || a.username.localeCompare(b.username, "en", { sensitivity: "base" }));
}

/** 👍 votes minus 👎 votes. */
export function shortlistScore(item: ShortlistItem): number {
  return Object.values(item.votes).reduce<number>((sum, vote) => sum + vote, 0);
}

/** The group's favorite first, then, among equals, the ones added earliest. */
export function sortShortlist(items: ShortlistItem[]): ShortlistItem[] {
  return [...items].sort((a, b) => shortlistScore(b) - shortlistScore(a) || a.addedAt - b.addedAt);
}

/** Whether everyone in the group gave it a thumbs up (a group of one doesn't count). */
export function everyoneLikes(item: ShortlistItem, group: RoommateGroup): boolean {
  return group.memberUids.length > 1 && group.memberUids.every((uid) => item.votes[uid] === 1);
}

/** Who voted 👍 and 👎, by username, alphabetically; someone no longer in the group is "someone who left". */
export function voters(item: ShortlistItem, group: RoommateGroup): { up: string[]; down: string[] } {
  const named = (vote: 1 | -1) =>
    Object.entries(item.votes)
      .filter(([, each]) => each === vote)
      .map(([uid]) => group.members[uid] ?? "someone who left")
      .sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
  return { up: named(1), down: named(-1) };
}

/** One shortlist entry per apartment: its building id made safe for a database id. */
export function shortlistDocId(buildingId: string): string {
  return encodeURIComponent(buildingId);
}
