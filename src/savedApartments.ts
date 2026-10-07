import type { Apartment } from "./apartment.ts";

/**
 * Apartments a user adds by hand are kept in their own browser (localStorage) until the app has accounts.
 * Storage can be unavailable (private windows, blocked site data), so every access is guarded
 * and the app still works, it just will not remember additions.
 */
const STORAGE_KEY = "uiuc-apartment-finder:manual-apartments";

export function loadSavedApartments(): Apartment[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? (JSON.parse(stored) as Apartment[]) : [];
  } catch {
    return [];
  }
}

/** Returns false when the browser would not let us save. */
export function saveApartments(apartments: Apartment[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(apartments));
    return true;
  } catch {
    return false;
  }
}
