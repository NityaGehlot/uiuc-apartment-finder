import { deleteDoc, doc, type Firestore, getDoc, setDoc } from "firebase/firestore";
import type { CalendarStore, ImportedCalendar } from "./weekCalendar.ts";

/**
 * Someone's imported Google Calendar, kept at users/{uid}/settings/calendar so it comes back whenever
 * they sign in, on any device. Only they can read or change it (firestore.rules). The app passes its
 * Firebase database; the emulator tests pass a local one.
 */
export function accountCalendarStore(database: Firestore, uid: string): CalendarStore {
  const calendarDoc = doc(database, "users", uid, "settings", "calendar");
  return {
    async load() {
      const snapshot = await getDoc(calendarDoc);
      return snapshot.exists() ? (snapshot.data() as ImportedCalendar) : null;
    },
    async save(calendar) {
      // Firestore can't store "undefined", so the events go through JSON to leave missing fields out.
      await setDoc(calendarDoc, { fileName: calendar.fileName, events: JSON.parse(JSON.stringify(calendar.events)), importedAt: Date.now() });
    },
    async remove() {
      await deleteDoc(calendarDoc);
    },
  };
}
