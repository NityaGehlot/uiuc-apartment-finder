import { collection, deleteDoc, doc, type FirestoreError, onSnapshot, setDoc, type Unsubscribe } from "firebase/firestore";
import type { BuildingWithDetails } from "./apartmentBuilding.ts";
import { database } from "./firebaseConfig.ts";
import { type SavedBuilding, savedDocumentId, storedFields, toSavedBuilding } from "./savedBuildings.ts";

/** Saved buildings live at users/{uid}/savedBuildings/{encoded building id}; only that person can see them. */
function savedCollection(uid: string) {
  return collection(database, "users", uid, "savedBuildings");
}

export async function saveBuilding(uid: string, building: BuildingWithDetails): Promise<void> {
  await setDoc(doc(savedCollection(uid), savedDocumentId(building.id)), toSavedBuilding(building, Date.now()));
}

/** Puts a removed building back exactly as it was, so it returns to the same place in the list. */
export async function restoreSavedBuilding(uid: string, saved: SavedBuilding): Promise<void> {
  await setDoc(doc(savedCollection(uid), savedDocumentId(saved.buildingId)), storedFields(saved));
}

export async function unsaveBuilding(uid: string, buildingId: string): Promise<void> {
  await deleteDoc(doc(savedCollection(uid), savedDocumentId(buildingId)));
}

/**
 * Keeps a live view of someone's saved buildings: called right away and again whenever they save or
 * remove one, in this browser or any other. Returns a function that stops watching (on sign out).
 */
export function watchSavedBuildings(
  uid: string,
  onChange: (saved: SavedBuilding[]) => void,
  onError: (error: FirestoreError) => void,
): Unsubscribe {
  return onSnapshot(
    savedCollection(uid),
    (snapshot) => onChange(snapshot.docs.map((document) => document.data() as SavedBuilding)),
    onError,
  );
}
