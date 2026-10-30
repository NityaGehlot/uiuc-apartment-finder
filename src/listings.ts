/**
 * Floor plans and prices read from landlords' own pages by `npm run fetch-listings`
 * (public/data/listings.json). Firecrawl reads each page with an AI model, so everything it returns
 * is checked here before the app shows it.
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
}

/** What we ask Firecrawl to read from each page (a JSON schema). */
export const FLOOR_PLAN_SCHEMA = {
  type: "object",
  properties: {
    floorPlans: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          bedrooms: { type: "number", description: "0 for a studio" },
          bathrooms: { type: "number" },
          squareFeetMin: { type: "number" },
          squareFeetMax: { type: "number" },
          rentPerBedMin: { type: "number", description: "Monthly rent per bed (per person)" },
          rentPerBedMax: { type: "number" },
          rentPerUnitMin: { type: "number", description: "Monthly rent for the whole unit" },
          rentPerUnitMax: { type: "number" },
          available: { type: "string", description: "When it's available, e.g. August 2027" },
        },
        required: ["name"],
      },
    },
  },
  required: ["floorPlans"],
} as const;

export const FLOOR_PLAN_PROMPT =
  "List every floor plan on this apartment page. Copy numbers exactly as shown; leave out any value the page doesn't show. Never guess.";

/** A number from Firecrawl, or null when it's missing or outside what makes sense for a campus apartment. */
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
 * Turns Firecrawl's answer into floor plans we trust: drops plans with nothing useful, ignores
 * impossible numbers, works out per-bed rent from the unit price when only that is shown, and
 * sorts by bedrooms.
 */
export function cleanFloorPlans(extracted: unknown): FloorPlan[] {
  const rawPlans = (extracted as { floorPlans?: unknown } | null)?.floorPlans;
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

/** "2 bed · 2 bath", "Studio · 1 bath". */
export function formatLayout(plan: FloorPlan): string {
  const beds = plan.bedrooms === null ? null : plan.bedrooms === 0 ? "Studio" : `${plan.bedrooms} bed`;
  const baths = plan.bathrooms === null ? null : `${plan.bathrooms} bath`;
  return [beds, baths].filter(Boolean).join(" · ") || plan.name;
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
    return { ...building, listing, website: building.website ?? listing.url, landlord: building.landlord ?? listing.landlord };
  });
}
