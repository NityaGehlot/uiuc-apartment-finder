import type { QueryDocumentSnapshot, QuerySnapshot } from "firebase/firestore";

/**
 * Keeps back a group or chat someone just joined or started until the database has saved it. Firebase
 * shows a person's own changes at once, but the rules only let saved members read what's inside, and a
 * request refused for being too early is never tried again. Changes to one already listed aren't kept
 * back. Use one per listener, with includeMetadataChanges so the confirmation is heard.
 */
export function holdUntilSaved(): (snapshot: QuerySnapshot) => QueryDocumentSnapshot[] {
  let listed = new Set<string>();
  return (snapshot) => {
    const ready = snapshot.docs.filter((each) => !each.metadata.hasPendingWrites || listed.has(each.id));
    listed = new Set(ready.map((each) => each.id));
    return ready;
  };
}
