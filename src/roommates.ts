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
}

/** An invite waiting in someone's Roommates tab. */
export interface GroupInvite {
  groupId: string;
  groupName: string;
  fromUsername: string;
  sentAt: number;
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
  /** A group from an invite link, or null when it no longer exists. */
  getGroup(groupId: string): Promise<RoommateGroup | null>;
  createGroup(me: Me, name: string): Promise<void>;
  /** Joins a group (from a link or an invite), clearing any invite to it. */
  joinGroup(group: RoommateGroup, me: Me): Promise<void>;
  /** Takes someone out of a group: themselves leaving, or the owner removing them. */
  leaveGroup(group: RoommateGroup, uid: string): Promise<void>;
  sendInvite(group: RoommateGroup, me: Me, username: string): Promise<"sent" | "no-such-user">;
  cancelInvite(group: RoommateGroup, uid: string): Promise<void>;
  declineInvite(uid: string, invite: GroupInvite): Promise<void>;
}

/** Enough for most apartments, and keeps the shortlist's votes readable. */
export const MAX_GROUP_SIZE = 8;
export const MAX_GROUP_NAME_LENGTH = 40;
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;
/** Firestore's generated ids: 20 letters and numbers. */
const GROUP_ID_PATTERN = /^([A-Za-z0-9]{20})(?:[^A-Za-z0-9].*)?$/;
const JOIN_PREFIX = "#roommates/join/";

export function validateGroupName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) {
    return "Give your group a name, like “Fall 2027 apartment”.";
  }
  if (trimmed.length > MAX_GROUP_NAME_LENGTH) {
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
export function inviteLink(pageAddress: string, groupId: string): string {
  return `${pageAddress}${JOIN_PREFIX}${groupId}`;
}

/** Whether the address is an invite link, even a damaged one. */
export function isInviteLink(hash: string): boolean {
  return hash.startsWith(JOIN_PREFIX);
}

/**
 * The group an invite link is for, or null when the address isn't one or the id is cut off. Chat apps
 * sometimes add a character to the end of a link (a period, slash, or bracket), so anything after the
 * 20-character id that isn't a letter or number is ignored.
 */
export function groupIdFromHash(hash: string): string | null {
  if (!isInviteLink(hash)) {
    return null;
  }
  return GROUP_ID_PATTERN.exec(hash.slice(JOIN_PREFIX.length))?.[1] ?? null;
}

/** The group's members with its owner first, then alphabetically. */
export function sortedMembers(group: RoommateGroup): { uid: string; username: string; isOwner: boolean }[] {
  return group.memberUids
    .map((uid) => ({ uid, username: group.members[uid] ?? "", isOwner: uid === group.ownerUid }))
    .sort((a, b) => Number(b.isOwner) - Number(a.isOwner) || a.username.localeCompare(b.username, "en", { sensitivity: "base" }));
}
