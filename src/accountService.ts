import {
  createUserWithEmailAndPassword,
  deleteUser,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, updateDoc, writeBatch } from "firebase/firestore";
import { type Profile, type SignUpInput, usernameKey } from "./accounts.ts";
import { auth, database } from "./firebaseConfig.ts";

/**
 * Data layout in Firestore:
 *   users/{uid}            { name, username, createdAt }   readable only by that person
 *   usernames/{lowercase}  { uid }                         one document per taken username
 * Creating both in one batch, plus the rules in firestore.rules, keeps usernames unique.
 */

/** Where someone is: signed out, signed in with a profile, or signed in (with Google) but no username yet. */
export type AccountState =
  | { status: "signed-out" }
  | { status: "needs-username"; suggestedName: string; email: string }
  | { status: "signed-in"; profile: Profile };

const usernameTakenError = Object.assign(new Error("Username taken"), { code: "username-taken" });

/** Everyone who wants to know about sign-in changes: the person icon, the saved apartments section, … */
const listeners: ((state: AccountState) => void)[] = [];
let currentState: AccountState | null = null;

function broadcast(state: AccountState): void {
  currentState = state;
  for (const listener of listeners) {
    listener(state);
  }
}
/** True while an email sign-up is saving its profile, so the app doesn't briefly ask for a username. */
let creatingProfile = false;

async function isUsernameTaken(username: string): Promise<boolean> {
  return (await getDoc(doc(database, "usernames", usernameKey(username)))).exists();
}

/** Saves the profile and claims the username in one step, so neither exists without the other. */
async function createProfile(user: User, name: string, username: string): Promise<void> {
  const batch = writeBatch(database);
  batch.set(doc(database, "users", user.uid), { name: name.trim(), username: username.trim(), createdAt: serverTimestamp() });
  batch.set(doc(database, "usernames", usernameKey(username)), { uid: user.uid });
  try {
    await batch.commit();
  } catch (error) {
    // The rules refuse the batch when someone else claimed the username in the last moment.
    throw (error as { code?: string }).code === "permission-denied" ? usernameTakenError : error;
  }
}

/** Creates an email-and-password account and its profile; if the profile fails, the account is removed again. */
export async function signUp(input: SignUpInput): Promise<void> {
  if (await isUsernameTaken(input.username)) {
    throw usernameTakenError;
  }
  creatingProfile = true;
  try {
    const { user } = await createUserWithEmailAndPassword(auth, input.email.trim(), input.password);
    try {
      await createProfile(user, input.name, input.username);
    } catch (error) {
      await deleteUser(user); // Don't leave an account with no profile behind.
      throw error;
    }
    await reportState(user);
  } finally {
    creatingProfile = false;
  }
}

export async function signIn(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(auth, email.trim(), password);
}

/** Emails a link to Firebase's page for choosing a new password. */
export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

/** Opens Google's sign-in window. First-time Google users are then asked to choose a username. */
export async function signInWithGoogle(): Promise<void> {
  await signInWithPopup(auth, new GoogleAuthProvider());
}

/** Finishes a Google sign-up by saving the name and chosen username. */
export async function completeProfile(name: string, username: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw Object.assign(new Error("Not signed in"), { code: "auth/user-not-found" });
  }
  if (await isUsernameTaken(username)) {
    throw usernameTakenError;
  }
  await createProfile(user, name, username);
  await reportState(user);
}

/**
 * Changes the signed-in person's name. Nobody is told the account changed, since that would reload their
 * group and chats, and a name shows only in their own profile.
 */
export async function changeName(name: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw Object.assign(new Error("Not signed in"), { code: "auth/user-not-found" });
  }
  await updateDoc(doc(database, "users", user.uid), { name: name.trim() });
  if (currentState?.status === "signed-in") {
    currentState = { ...currentState, profile: { ...currentState.profile, name: name.trim() } };
  }
}

/** Whether the signed-in person has a password here, rather than only signing in with Google. */
export function usesPassword(): boolean {
  return auth.currentUser?.providerData.some((provider) => provider.providerId === "password") ?? false;
}

export async function signOutOfAccount(): Promise<void> {
  await signOut(auth);
}

async function loadProfile(user: User): Promise<Profile | null> {
  const snapshot = await getDoc(doc(database, "users", user.uid));
  if (!snapshot.exists()) {
    return null;
  }
  const { name, username } = snapshot.data() as { name: string; username: string };
  return { name, username, email: user.email ?? "" };
}

async function reportState(user: User | null): Promise<void> {
  if (!user) {
    broadcast({ status: "signed-out" });
    return;
  }
  const profile = await loadProfile(user);
  broadcast(
    profile
      ? { status: "signed-in", profile }
      : { status: "needs-username", suggestedName: user.displayName ?? "", email: user.email ?? "" },
  );
}

/** The signed-in person's id, or null; used to find their saved apartments. */
export function currentUserId(): string | null {
  return auth.currentUser?.uid ?? null;
}

/**
 * Calls back whenever the account state changes, including when the page first loads and Firebase
 * remembers someone who signed in earlier. Several parts of the app can each watch.
 */
export function watchAccount(onChange: (state: AccountState) => void): void {
  listeners.push(onChange);
  if (currentState) {
    onChange(currentState);
  }
}

onAuthStateChanged(auth, (user) => {
  if (user && creatingProfile) {
    return; // signUp reports the finished profile itself.
  }
  void reportState(user).catch(() => broadcast({ status: "signed-out" }));
});
