import type { TrueCost } from "./trueCost.ts";
/** One apartment the app can show, whether pulled from a landlord's site or added by hand. */
export interface Apartment {
  id: string;
  /** Who the listing came from, e.g. a landlord's name, or "Added by you". */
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
  /** Set on a row for a building saved from the map, so the table can show or un-save it. */
  savedBuildingId?: string;
  /** Text for buildings with several floor plans, shown instead of the single number, e.g. "2–4". */
  labels?: { listedRent?: string; bedrooms?: string; bathrooms?: string; squareFeet?: string };
  /** For a building saved from the map: what its landlord's page says it has, like "In-unit laundry" (src/amenities.ts). */
  amenities?: string[];
  /** For a building saved from the map: its true monthly cost, from its floor plans (src/trueCost.ts). */
  trueCost?: TrueCost | null;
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
