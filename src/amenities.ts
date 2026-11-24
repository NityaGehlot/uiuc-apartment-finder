/**
 * Amenities read from a landlord's page for one building (by `npm run fetch-listings`), shown as
 * short tags in the apartment's panel and in Compare. Only what a building's own page says counts;
 * a page about many buildings, or one that doesn't say, leaves them unknown rather than guessed.
 */
export const AMENITIES = [
  { id: "in-unit-laundry", label: "In-unit laundry" },
  { id: "shared-laundry", label: "Shared laundry" },
  { id: "parking", label: "Parking" },
  { id: "furnished", label: "Furnished" },
  { id: "gym", label: "Gym" },
  { id: "pool", label: "Pool" },
  { id: "study", label: "Study rooms" },
] as const;

export type Amenity = (typeof AMENITIES)[number]["id"];

/** How each amenity is worded on landlords' pages, and wording that looks alike but isn't it. */
const WORDING: Record<Amenity, { says: RegExp; not?: RegExp }> = {
  // "In-Unit Washer & Dryer", "Washer/dryer in unit", "a full size washer and dryer" (in the apartment).
  // A sentence about a coin-op or shared laundry room isn't about laundry in the apartment.
  "in-unit-laundry": { says: /in[- ]?(unit|suite|home) (washer|laundry)|(washer|laundry)[^.\n]{0,25}\bin[- ]?(unit|each)|washers? ?(and|&|\/) ?dryers?/, not: /[^.\n]*(coin[- ]?op|laundry room|shared laundry)[^.\n]*/ },
  "shared-laundry": { says: /on[- ]site laundry|laundry (room|facilit)|coin[- ]?op[a-z]* laundry|shared laundry/ },
  parking: { says: /\bparking\b/, not: /\bno (on[- ]site )?parking\b/ },
  furnished: { says: /(^|[^n])furnished|(^|[^n])furnishings/ },
  gym: { says: /fitness (center|centre|room)|\bgym\b/ },
  pool: { says: /\b(swimming |rooftop |outdoor |indoor )?pool\b(?! table)/ },
  study: { says: /study (rooms?|lounges?|spaces?|areas?)/ },
};

/** The amenities a building's page mentions, in a fixed order; in-unit laundry wins over a shared laundry room. */
export function findAmenities(pageText: string): Amenity[] {
  const text = pageText.toLowerCase();
  const found = AMENITIES.map((amenity) => amenity.id).filter((id) => {
    const { says, not } = WORDING[id];
    // A look-alike ("No parking") only rules it out when nothing else on the page says it
    // ("No street parking; garage parking available" still counts).
    const withoutLookAlikes = not ? text.replace(new RegExp(not.source, "g"), "") : text;
    return says.test(withoutLookAlikes);
  });
  return found.includes("in-unit-laundry") ? found.filter((id) => id !== "shared-laundry") : found;
}

/** Amenities as read back from the data file: only known ones, once each, in order. */
export function cleanAmenities(raw: unknown): Amenity[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return AMENITIES.map((amenity) => amenity.id).filter((id) => raw.includes(id));
}

export function amenityLabels(amenities: Amenity[]): string[] {
  return amenities.map((id) => AMENITIES.find((amenity) => amenity.id === id)!.label);
}
