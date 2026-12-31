import { deleteApp, type FirebaseApp, initializeApp } from "firebase/app";
import { connectFirestoreEmulator, doc, type Firestore, getFirestore, serverTimestamp, writeBatch } from "firebase/firestore";
import { expect } from "vitest";
import type { Me, RoommateGroup } from "../../src/roommates.ts";
import { createRoommatesService } from "../../src/roommatesService.ts";

/** Made-up people and their browsers, for the tests that run in Firebase's local emulator. */
const PROJECT = "demo-apartment-finder";
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080").split(":");

export const nitya: Me = { uid: "u1", username: "Nitya" };
export const alex: Me = { uid: "u2", username: "alex" };
export const sam: Me = { uid: "u3", username: "sam" };

const apps: FirebaseApp[] = [];

/** A browser signed in as this person (or signed out), talking to the emulator. */
export function databaseFor(person: Me | null): Firestore {
  const app = initializeApp({ projectId: PROJECT, apiKey: "emulator" }, `app-${apps.length}`);
  apps.push(app);
  const database = getFirestore(app);
  connectFirestoreEmulator(database, host, Number(port), person ? { mockUserToken: { sub: person.uid, user_id: person.uid } } : undefined);
  return database;
}

/** Makes an account's profile and username, the way signing up does (one batch, as the rules require). */
export async function signUp(person: Me): Promise<Firestore> {
  const database = databaseFor(person);
  const batch = writeBatch(database);
  batch.set(doc(database, "users", person.uid), { name: person.username, username: person.username, createdAt: serverTimestamp() });
  batch.set(doc(database, "usernames", person.username.toLowerCase()), { uid: person.uid });
  await batch.commit();
  return database;
}

export async function emptyDatabase(): Promise<void> {
  await fetch(`http://${host}:${port}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: "DELETE" });
}

/** Saves a document as Firebase itself would, ignoring the rules: for data from before a rule existed. */
export async function writePastRules(path: string, data: object): Promise<void> {
  const encode = (value: unknown): object =>
    Array.isArray(value)
      ? { arrayValue: { values: value.map(encode) } }
      : typeof value === "object"
        ? { mapValue: { fields: encodeFields(value!) } }
        : typeof value === "number"
          ? { integerValue: String(value) }
          : { stringValue: value };
  const encodeFields = (fields: object) => Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, encode(value)]));
  const response = await fetch(`http://${host}:${port}/v1/projects/${PROJECT}/databases/(default)/documents/${path}`, {
    method: "PATCH",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({ fields: encodeFields(data) }),
  });
  expect(response.status).toBe(200);
}

/** Joins the group the way the app does with its invite link. */
export async function joinWithLink(database: Firestore, group: RoommateGroup, person: Me): Promise<void> {
  const service = createRoommatesService(database);
  await service.joinGroup((await service.openLink({ groupId: group.id, code: group.linkCode ?? null }, person.uid))!, person);
}

export async function closeBrowsers(): Promise<void> {
  await Promise.all(apps.splice(0).map((app) => deleteApp(app)));
}

/** The rules must refuse this. */
export async function denied(attempt: Promise<unknown>): Promise<void> {
  await expect(attempt).rejects.toMatchObject({ code: "permission-denied" });
}
