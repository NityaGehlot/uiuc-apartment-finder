/** One apartment the app can show, whether pulled from a landlord's site or added by hand. */
export interface Apartment {
  id: string;
  /** Who the listing came from, e.g. "Ramshaw", or "Added by you". */
  source: string;
  title: string;
  address: string;
  latitude: number;
  longitude: number;
  /** Monthly rent in dollars as listed, or null when the listing has no number. */
  monthlyRent: number | null;
  /** True when the listed rent is for one bedroom (an individual lease), not the whole unit. */
  rentIsPerPerson: boolean;
  bedrooms: number | null;
  bathrooms: number | null;
  squareFeet: number | null;
  /** Free text from the listing, e.g. "NOW" or "8/1/27". */
  available: string;
  petPolicy: string;
  /** Link to the original listing, so users can check details and apply there. */
  listingUrl: string | null;
  photoUrl: string | null;
}

export const MANUAL_SOURCE = "Added by you";

/** What one person pays per month, so whole-unit and individual leases compare fairly. */
export function rentPerPerson(apartment: Apartment): number | null {
  if (apartment.monthlyRent === null) {
    return null;
  }
  if (apartment.rentIsPerPerson || !apartment.bedrooms) {
    return apartment.monthlyRent; // Studios and individual leases are already one person's rent.
  }
  return Math.round(apartment.monthlyRent / apartment.bedrooms);
}

/** Below this much per bedroom, a "whole unit" rent is almost certainly really per person. */
const LOWEST_REALISTIC_RENT_PER_BEDROOM = 250;

/**
 * Listings rarely say outright whether rent is per person, so we guess from the title
 * ("Individual Bedroom Leases") and from rents too low to be for a whole unit.
 */
export function guessRentIsPerPerson(title: string, monthlyRent: number | null, bedrooms: number | null): boolean {
  if (/individual|bedroom leas|furnished bedrooms|per (person|bed)/i.test(title)) {
    return true;
  }
  if (monthlyRent !== null && bedrooms) {
    return monthlyRent / bedrooms < LOWEST_REALISTIC_RENT_PER_BEDROOM;
  }
  return false;
}

/** Pulls the first number out of text like "$1,300", "1,000" or "$1,200 - $1,400". */
export function parseFirstNumber(text: string | undefined): number | null {
  const match = text?.replace(/,/g, "").match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
}
