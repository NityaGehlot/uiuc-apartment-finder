import { collection, deleteDoc, deleteField, doc, type FirestoreError, onSnapshot, setDoc, type Unsubscribe, updateDoc } from "firebase/firestore";
import type { BuildingWithDetails } from "./apartmentBuilding.ts";
import { database } from "./firebaseConfig.ts";
import { type SavedBuilding, savedDocumentId, storedFields, toSavedBuilding } from "./savedBuildings.ts";
import { cleanAdjustments, type CostAdjustments } from "./trueCost.ts";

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

/** Keeps the person's own costs for a saved building with it. */
export async function saveCosts(uid: string, buildingId: string, costs: CostAdjustments): Promise<void> {
  await updateDoc(doc(savedCollection(uid), savedDocumentId(buildingId)), { costs });
}

/** Goes back to the estimates for a saved building. */
export async function clearCosts(uid: string, buildingId: string): Promise<void> {
  await updateDoc(doc(savedCollection(uid), savedDocumentId(buildingId)), { costs: deleteField() });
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
    (snapshot) =>
      onChange(
        snapshot.docs.map((document) => {
          const data = document.data() as SavedBuilding;
          // Only sensible numbers make it into the costs, whatever was stored.
          return data.costs ? { ...data, costs: cleanAdjustments(data.costs) } : data;
        }),
      ),
    onError,
  );
}
