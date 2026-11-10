import { doc, type Firestore, getDoc, setDoc } from "firebase/firestore";
import { parseNeeds } from "./apartmentNeeds.ts";
import type { NeedsStore } from "./needsPanel.ts";

/**
 * Someone's "What are you looking for?" answers, kept at users/{uid}/settings/needs so they come back
 * whenever they sign in, on any device. Only they can read or change them (firestore.rules). The app
 * passes its Firebase database; the emulator tests pass a local one.
 */
export function accountNeedsStore(database: Firestore, uid: string): NeedsStore {
  const needsDoc = doc(database, "users", uid, "settings", "needs");
  return {
    async load() {
      const snapshot = await getDoc(needsDoc);
      // parseNeeds checks every value, so anything unexpected becomes "any".
      return snapshot.exists() ? parseNeeds(JSON.stringify(snapshot.data())) : null;
    },
    async save(needs) {
      await setDoc(needsDoc, { ...needs, updatedAt: Date.now() });
    },
  };
}
