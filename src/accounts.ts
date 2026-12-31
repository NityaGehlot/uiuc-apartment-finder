import { isTooLong } from "./characters.ts";

/** What a person types to create an account. */
export interface SignUpInput {
  name: string;
  username: string;
  email: string;
  password: string;
}

/** A signed-in person's profile, as stored in the `users` collection. */
export interface Profile {
  name: string;
  /** Shown on reviews, exactly as the person typed it (e.g. "NityaG"). */
  username: string;
  email: string;
}

export const MIN_PASSWORD_LENGTH = 8;
const MAX_NAME_LENGTH = 50;
/** 3–20 letters, numbers, or underscores: readable in reviews and safe in web addresses. */
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

/**
 * The form of a username used to keep usernames unique, ignoring capitals: "NityaG" and "nityag"
 * can't both exist.
 */
export function usernameKey(username: string): string {
  return username.trim().toLowerCase();
}

/** Checks the sign-up form and explains the first problem, or returns null when it's all fine. */
export function validateSignUp(input: SignUpInput): string | null {
  const profileProblem = validateProfile(input.name, input.username);
  if (profileProblem) {
    return profileProblem;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    return "Enter a valid email address.";
  }
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    return `Passwords need at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return null;
}

export function validateName(nameInput: string): string | null {
  const name = nameInput.trim();
  if (!name) {
    return "Enter your name.";
  }
  return isTooLong(name, MAX_NAME_LENGTH) ? `Your name can be at most ${MAX_NAME_LENGTH} characters.` : null;
}

/** Checks a name and username (used for email sign-up and when a Google user picks a username). */
export function validateProfile(nameInput: string, username: string): string | null {
  const nameProblem = validateName(nameInput);
  if (nameProblem) {
    return nameProblem;
  }
  if (!USERNAME_PATTERN.test(username.trim())) {
    return "Usernames are 3–20 characters: letters, numbers, and underscores only.";
  }
  return null;
}

/** Firebase's error codes, turned into messages that say what to do next. */
const FRIENDLY_ERRORS: Record<string, string> = {
  "auth/email-already-in-use": "An account with that email already exists. Try signing in instead.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/missing-email": "Enter your email address.",
  "auth/weak-password": `Passwords need at least ${MIN_PASSWORD_LENGTH} characters.`,
  "auth/invalid-credential": "That email and password don't match an account. Check them and try again.",
  "auth/wrong-password": "That email and password don't match an account. Check them and try again.",
  "auth/user-not-found": "That email and password don't match an account. Check them and try again.",
  "auth/too-many-requests": "Too many tries. Wait a minute and try again.",
  "auth/network-request-failed": "Couldn't reach the server. Check your internet connection and try again.",
  "username-taken": "That username is taken. Try another one.",
  "auth/popup-closed-by-user": "The Google window was closed before signing in. Try again when you're ready.",
  "auth/popup-blocked": "Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.",
  "auth/operation-not-allowed": "This sign-in method isn't turned on yet.",
  "permission-denied": "The database's security rules didn't allow that. The latest firestore.rules may need publishing.",
};

export function friendlyError(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  return (code && FRIENDLY_ERRORS[code]) ?? "Something went wrong. Please try again.";
}

/** Whether the database's rules refused something, such as a message to someone who blocked the sender. */
export function wasRefused(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === "permission-denied";
}

/** Explains why a list from someone's account (saved apartments, classes) couldn't load, from Firebase's error code. */
export function listLoadError(code: string | undefined, listName: string): string {
  if (code === "permission-denied") {
    return `Your ${listName} are blocked by the database's security rules. If you just updated the app, publish the latest firestore.rules in the Firebase console.`;
  }
  if (code === "unavailable") {
    return "Couldn't reach the database. Check your internet connection and reload the page.";
  }
  return `Couldn't load your ${listName}. Reload the page to try again.`;
}
