import { type Amenity, cleanAmenities } from "./amenities.ts";
/**
 * Floor plans and prices read from landlords' own pages by `npm run fetch-listings`
 * (public/data/listings.json). Web pages are messy and change without warning, so everything read
 * from them is checked here before the app shows it.
 */

/** One layout in a building, e.g. "3 Bedroom": 3 bed, 3 bath, 1306–1364 sq ft, $950–$983/bed. */
export interface FloorPlan {
  name: string;
  bedrooms: number | null;
  bathrooms: number | null;
  squareFeetMin: number | null;
  squareFeetMax: number | null;
  rentPerBedMin: number | null;
  rentPerBedMax: number | null;
  /** As the landlord wrote it, e.g. "August 2027". */
  available: string | null;
}

/** A building's floor plans from one landlord page. */
export interface BuildingListing {
  landlord: string;
  url: string;
  /** The day the page was read, e.g. "2026-10-24". */
  checkedOn: string;
  floorPlans: FloorPlan[];
  /** What the building's own page says it has (src/amenities.ts); absent when the page didn't say, or covers many buildings. */
  amenities?: Amenity[];
}

/** A number read from a page, or null when it's missing or outside what makes sense for a campus apartment. */
function numberBetween(value: unknown, min: number, max: number): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : null;
}

function text(value: unknown, maxLength: number): string | null {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, maxLength) : null;
}

/** The low and high ends of a range, filling in whichever one is missing. */
function range(low: number | null, high: number | null): [number | null, number | null] {
  if (low !== null && high !== null && low > high) {
    return [high, low];
  }
  return [low ?? high, high ?? low];
}

/**
 * Turns plans read from a page into floor plans we trust: drops plans with nothing useful, ignores
 * impossible numbers, works out per-bed rent from the unit price when only that is shown, and
 * sorts by bedrooms.
 */
export function cleanFloorPlans(rawPlans: unknown): FloorPlan[] {
  if (!Array.isArray(rawPlans)) {
    return [];
  }
  const plans = rawPlans.flatMap((raw: Record<string, unknown>): FloorPlan[] => {
    const bedrooms = numberBetween(raw?.bedrooms, 0, 10);
    const bathrooms = numberBetween(raw?.bathrooms, 0.5, 10);
    const [squareFeetMin, squareFeetMax] = range(numberBetween(raw?.squareFeetMin, 100, 10_000), numberBetween(raw?.squareFeetMax, 100, 10_000));
    let [rentPerBedMin, rentPerBedMax] = range(numberBetween(raw?.rentPerBedMin, 100, 5_000), numberBetween(raw?.rentPerBedMax, 100, 5_000));
    if (rentPerBedMin === null && bedrooms !== null) {
      const [unitMin, unitMax] = range(numberBetween(raw?.rentPerUnitMin, 100, 20_000), numberBetween(raw?.rentPerUnitMax, 100, 20_000));
      const beds = Math.max(bedrooms, 1); // A studio's whole-unit price is its per-bed price.
      [rentPerBedMin, rentPerBedMax] = [unitMin, unitMax].map((unit) => (unit === null ? null : Math.round(unit / beds)));
    }
    const plan: FloorPlan = {
      name: text(raw?.name, 60) ?? (bedrooms === null ? "Floor plan" : bedroomLabel(bedrooms)),
      bedrooms,
      bathrooms,
      squareFeetMin,
      squareFeetMax,
      rentPerBedMin,
      rentPerBedMax,
      available: text(raw?.available, 40),
    };
    return bedrooms === null && rentPerBedMin === null ? [] : [plan];
  });
  return plans.sort((a, b) => (a.bedrooms ?? 99) - (b.bedrooms ?? 99));
}

function bedroomLabel(bedrooms: number): string {
  return bedrooms === 0 ? "Studio" : `${bedrooms} Bedroom`;
}

/** True when the landlord marks a floor plan as already taken ("Leased"). */
export function isLeased(plan: FloorPlan): boolean {
  return /\bleased\b/i.test(plan.available ?? "");
}

/** True when the landlord's page lists the building's layouts and every one of them says Leased. */
export function isFullyLeased(listing: BuildingListing | undefined): boolean {
  const plans = listing?.floorPlans ?? [];
  return plans.length > 0 && plans.every(isLeased);
}

/**
 * "Fully leased", "2 of 3 layouts still available", or "All 3 layouts still available", with the day
 * the landlord's page was read; null when the page didn't say whether anything is leased.
 */
export function describeLeaseStatus(listing: BuildingListing | undefined): string | null {
  const plans = listing?.floorPlans ?? [];
  if (!listing || !plans.some((plan) => plan.available !== null)) {
    return null;
  }
  const openCount = plans.filter((plan) => !isLeased(plan)).length;
  let status: string;
  if (openCount === 0) {
    status = "Fully leased";
  } else if (openCount < plans.length) {
    status = `${openCount} of ${plans.length} layouts still available`;
  } else {
    status = plans.length === 1 ? "Still available" : `All ${plans.length} layouts still available`;
  }
  return `${status} · checked ${formatCheckedOn(listing.checkedOn, { withYear: false })}`;
}

/** "2026-10-24" -> "Oct 24, 2026", or "Oct 24" (read as a calendar date, so time zones can't shift the day). */
export function formatCheckedOn(isoDate: string, { withYear = true } = {}): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}) });
}

/**
 * The cheapest and priciest per-bed rent across a building's floor plans, or null when none has a
 * price. Leased plans are left out when any are still open, so "From $…" is a price you could get.
 */
export function rentPerBedRange(listing: BuildingListing | undefined): { min: number; max: number } | null {
  const plans = listing?.floorPlans ?? [];
  const openPlans = plans.filter((plan) => !isLeased(plan));
  const prices = (openPlans.length ? openPlans : plans).flatMap((plan) => [plan.rentPerBedMin, plan.rentPerBedMax]).filter((price) => price !== null);
  return prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : null;
}

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/** "$900/bed", or "$900–$1,138/bed" for a range. */
export function formatPerBed(min: number | null, max: number | null): string {
  if (min === null) {
    return "—";
  }
  return max === null || max === min ? `${dollars.format(min)}/bed` : `${dollars.format(min)}–${dollars.format(max)}/bed`;
}

/** "2 bed · 2 bath", "Studio · 1 bath", or "2 bed · 1 bath · shared bedroom" when its price is for a bed in a shared one. */
export function formatLayout(plan: FloorPlan): string {
  const beds = plan.bedrooms === null ? null : plan.bedrooms === 0 ? "Studio" : `${plan.bedrooms} bed`;
  const baths = plan.bathrooms === null ? null : `${plan.bathrooms} bath`;
  const shared = beds && /\bshared\b/i.test(plan.name) ? "shared bedroom" : null;
  return [beds, baths, shared].filter(Boolean).join(" · ") || plan.name;
}

/** "1,024–1,028", or "—" when the page didn't say. */
export function formatSquareFeet(plan: FloorPlan): string {
  const { squareFeetMin: min, squareFeetMax: max } = plan;
  if (min === null) {
    return "—";
  }
  return max === null || max === min ? min.toLocaleString("en-US") : `${min.toLocaleString("en-US")}–${max.toLocaleString("en-US")}`;
}

/**
 * Attaches each building's listing (listings are keyed by building id). A building with no website
 * of its own links to its listing page instead, and takes the listing's landlord if it had none.
 */
export function applyListings<T extends { id: string; website: string | null; landlord: string | null }>(
  buildings: T[],
  listings: Record<string, BuildingListing>,
): (T & { listing?: BuildingListing })[] {
  return buildings.map((building) => {
    const listing = listings[building.id];
    if (!listing) {
      return building;
    }
    // Only known amenities make it through, whatever the data file says.
    const { amenities: rawAmenities, ...rest } = listing;
    const amenities = cleanAmenities(rawAmenities);
    const cleaned: BuildingListing = amenities.length ? { ...rest, amenities } : rest;
    return { ...building, listing: cleaned, website: building.website ?? listing.url, landlord: building.landlord ?? listing.landlord };
  });
}
