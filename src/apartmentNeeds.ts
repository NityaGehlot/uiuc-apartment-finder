import type { BuildingWithDetails } from "./apartmentBuilding.ts";
import { type LatLng, MAIN_QUAD } from "./distance.ts";
import { type FloorPlan, isFullyLeased, isLeased } from "./listings.ts";
import { averageWalkMinutes, type CampusClass } from "./myClasses.ts";
import { walkingMinutes } from "./walkTimes.ts";

/** What someone is looking for, from the "What are you looking for?" box. Null means "any". */
export interface ApartmentNeeds {
  /** A per-bed price range: from the minimum, up to but not including the maximum (null on either end means open). */
  minRentPerBed: number | null;
  maxRentPerBed: number | null;
  /** 0 for a studio; 5 means five or more. */
  bedrooms: number | null;
  maxWalkMinutes: number | null;
  /** Measure the walk to the Main Quad, or on average to the person's own classes. */
  walkTo: "quad" | "classes";
  hideFullyLeased: boolean;
}

export const NO_NEEDS: ApartmentNeeds = { minRentPerBed: null, maxRentPerBed: null, bedrooms: null, maxWalkMinutes: null, walkTo: "quad", hideFullyLeased: true };

/** How a building fits: a match, not a match, or unknown because its landlord's prices aren't in the app. */
export type NeedsFit = "match" | "miss" | "noPrice";

export interface NeedsMatch {
  building: BuildingWithDetails;
  walkMinutes: number;
  /** The per-bed price of the cheapest layout that fits (its whole range), or null when there's no price. */
  rentPerBed: { min: number; max: number | null } | null;
}

export interface NeedsResult {
  fits: Map<string, NeedsFit>;
  /** Closest walk first, then cheapest. */
  matches: NeedsMatch[];
  noPriceCount: number;
}

export function hasPriceRange(needs: ApartmentNeeds): boolean {
  return needs.minRentPerBed !== null || needs.maxRentPerBed !== null;
}

/** True once a price range, bedroom count, or walk is chosen; "hide fully leased" alone changes nothing. */
export function hasNeeds(needs: ApartmentNeeds): boolean {
  return hasPriceRange(needs) || needs.bedrooms !== null || needs.maxWalkMinutes !== null;
}

/** Whether prices from `low` to `high` reach into the chosen range, e.g. $780–$850 is in "$800 – $1,000". */
export function inPriceRange(low: number, high: number, needs: ApartmentNeeds): boolean {
  return (needs.maxRentPerBed === null || low < needs.maxRentPerBed) && (needs.minRentPerBed === null || high >= needs.minRentPerBed);
}

/** The walk the person asked about: on average to their classes, or to the Main Quad. */
export function walkMinutes(place: LatLng, needs: ApartmentNeeds, classes: CampusClass[]): number {
  return (needs.walkTo === "classes" ? averageWalkMinutes(place, classes) : null) ?? walkingMinutes(place, MAIN_QUAD);
}

/** Whether a count of bedrooms is the one asked for; 5 means five or more. */
export function bedroomsMatch(count: number | null, bedrooms: number | null): boolean {
  if (bedrooms === null) {
    return true;
  }
  return count !== null && (bedrooms >= 5 ? count >= 5 : count === bedrooms);
}

export function hasBedrooms(plan: FloorPlan, bedrooms: number | null): boolean {
  return bedroomsMatch(plan.bedrooms, bedrooms);
}

export function withinBudget(plan: FloorPlan, needs: ApartmentNeeds): boolean {
  if (!hasPriceRange(needs)) {
    return true;
  }
  return plan.rentPerBedMin !== null && inPriceRange(plan.rentPerBedMin, plan.rentPerBedMax ?? plan.rentPerBedMin, needs);
}

/** The layouts that could be rented: leased ones are left out when the person asked to hide them. */
export function rentablePlans(building: BuildingWithDetails, needs: ApartmentNeeds): FloorPlan[] {
  const plans = building.listing?.floorPlans ?? [];
  return needs.hideFullyLeased ? plans.filter((plan) => !isLeased(plan)) : plans;
}

/** The layouts that fit, or null when the building doesn't have the information to tell. */
function fittingPlans(building: BuildingWithDetails, needs: ApartmentNeeds): FloorPlan[] | null {
  const plans = rentablePlans(building, needs);
  if (hasPriceRange(needs) && !plans.some((plan) => plan.rentPerBedMin !== null)) {
    return null;
  }
  if (needs.bedrooms !== null && !plans.some((plan) => plan.bedrooms !== null)) {
    return null;
  }
  return plans.filter((plan) => hasBedrooms(plan, needs.bedrooms) && withinBudget(plan, needs));
}

export function fitOf(building: BuildingWithDetails, needs: ApartmentNeeds, classes: CampusClass[]): NeedsFit {
  // Things every building can be judged on come first, so a far-away building is a miss, not "unknown".
  if (needs.maxWalkMinutes !== null && walkMinutes(building, needs, classes) > needs.maxWalkMinutes) {
    return "miss";
  }
  if (needs.hideFullyLeased && isFullyLeased(building.listing)) {
    return "miss";
  }
  if (!hasPriceRange(needs) && needs.bedrooms === null) {
    return "match";
  }
  const plans = fittingPlans(building, needs);
  if (plans === null) {
    // A price typed in by hand can still answer a price question, though not a bedroom one.
    const typedPrice = building.details.rentPerPersonFrom;
    if (needs.bedrooms === null && typedPrice !== undefined) {
      return inPriceRange(typedPrice, building.details.rentPerPersonTo ?? typedPrice, needs) ? "match" : "miss";
    }
    return "noPrice";
  }
  return plans.length > 0 ? "match" : "miss";
}

function cheapestFittingPrice(building: BuildingWithDetails, needs: ApartmentNeeds): NeedsMatch["rentPerBed"] {
  const priced = (fittingPlans(building, needs) ?? []).filter((plan) => plan.rentPerBedMin !== null);
  if (priced.length === 0) {
    const typed = building.details.rentPerPersonFrom;
    return typed === undefined ? null : { min: typed, max: building.details.rentPerPersonTo ?? null };
  }
  const cheapest = priced.reduce((best, plan) => (plan.rentPerBedMin! < best.rentPerBedMin! ? plan : best));
  return { min: cheapest.rentPerBedMin!, max: cheapest.rentPerBedMax };
}

/** How every building fits, the matches closest walk first (then cheapest), and how many have no price info. */
export function findMatches(buildings: BuildingWithDetails[], needs: ApartmentNeeds, classes: CampusClass[]): NeedsResult {
  const fits = new Map<string, NeedsFit>();
  const matches: NeedsMatch[] = [];
  let noPriceCount = 0;
  for (const building of buildings) {
    const fit = fitOf(building, needs, classes);
    fits.set(building.id, fit);
    if (fit === "noPrice") {
      noPriceCount++;
    } else if (fit === "match") {
      matches.push({ building, walkMinutes: walkMinutes(building, needs, classes), rentPerBed: cheapestFittingPrice(building, needs) });
    }
  }
  matches.sort((a, b) => a.walkMinutes - b.walkMinutes || (a.rentPerBed?.min ?? Infinity) - (b.rentPerBed?.min ?? Infinity));
  return { fits, matches, noPriceCount };
}

export function describeMatchCount(matchCount: number, noPriceCount: number): string {
  if (matchCount === 0 && noPriceCount === 0) {
    return "No apartments match. Try a different price range or a longer walk.";
  }
  const matches = matchCount === 1 ? "1 apartment matches" : `${matchCount} apartments match`;
  // The key's "No price or bedroom info" row shows them, so the count alone is enough here.
  return noPriceCount > 0 ? `${matches} · ${noPriceCount} without prices hidden` : matches;
}

/** A number from saved answers, or null when it's missing or outside what the form offers. */
function numberBetween(value: unknown, min: number, max: number): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : null;
}

/** Saved answers from last time, with anything unreadable or out of range left as "any". */
export function parseNeeds(saved: string | null): ApartmentNeeds {
  try {
    const parsed = JSON.parse(saved ?? "null") as Record<string, unknown> | null;
    if (parsed && typeof parsed === "object") {
      return {
        minRentPerBed: numberBetween(parsed.minRentPerBed, 1, 10_000),
        maxRentPerBed: numberBetween(parsed.maxRentPerBed, 1, 10_000),
        bedrooms: numberBetween(parsed.bedrooms, 0, 5),
        maxWalkMinutes: numberBetween(parsed.maxWalkMinutes, 1, 120),
        walkTo: parsed.walkTo === "classes" ? "classes" : "quad",
        hideFullyLeased: parsed.hideFullyLeased !== false,
      };
    }
  } catch {
    // Unreadable saved answers just mean starting fresh.
  }
  return NO_NEEDS;
}

/** How a chosen price range reads in the app, e.g. "$800 – $1,000", "Under $600", or "$1,500 and up". */
export function priceRangeLabel(needs: ApartmentNeeds): string {
  const dollars = (amount: number) => `$${amount.toLocaleString("en-US")}`;
  const { minRentPerBed: min, maxRentPerBed: max } = needs;
  if (min === null && max !== null) {
    return `Under ${dollars(max)}`;
  }
  if (min !== null && max === null) {
    return `${dollars(min)} and up`;
  }
  return min !== null && max !== null ? `${dollars(min)} – ${dollars(max)}` : "Any";
}
