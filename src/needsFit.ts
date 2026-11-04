import { type Apartment, rentPerPerson } from "./apartment.ts";
import type { BuildingWithDetails } from "./apartmentBuilding.ts";
import {
  type ApartmentNeeds,
  bedroomsMatch,
  hasBedrooms,
  hasNeeds,
  hasPriceRange,
  inPriceRange,
  priceRangeLabel,
  rentablePlans,
  walkMinutes,
  withinBudget,
} from "./apartmentNeeds.ts";
import { formatPerBed, isFullyLeased } from "./listings.ts";
import type { CampusClass } from "./myClasses.ts";

/** One row of the Compare table: the apartment, and the building it came from when it was saved from the map. */
export interface ComparedPlace {
  apartment: Apartment;
  building?: BuildingWithDetails;
}

/** The things a person can fill in that "Best for you" weighs. */
export type NeedKey = "price" | "bedrooms" | "walk";

/** How one apartment does on one thing the person is looking for, e.g. yes, "$900/bed". */
export interface NeedCheck {
  need: NeedKey | "leased";
  result: "yes" | "no" | "unknown";
  text: string;
}

type CheckResult = Omit<NeedCheck, "need">;

function bedroomLabel(bedrooms: number): string {
  if (bedrooms === 0) {
    return "Studio";
  }
  return bedrooms >= 5 ? "5+ bed" : `${bedrooms} bed`;
}

/** The price check for a saved building, judged on the layouts with the bedrooms asked for when it has them. */
function buildingPriceCheck(building: BuildingWithDetails, needs: ApartmentNeeds): CheckResult {
  const plans = rentablePlans(building, needs);
  const withBedrooms = plans.filter((plan) => hasBedrooms(plan, needs.bedrooms));
  const priced = (withBedrooms.length ? withBedrooms : plans).filter((plan) => plan.rentPerBedMin !== null);
  if (priced.length === 0) {
    const typed = building.details.rentPerPersonFrom;
    return typed === undefined ? { result: "unknown", text: "Price not listed" } : priceCheck(typed, building.details.rentPerPersonTo ?? typed, needs);
  }
  const fitting = priced.filter((plan) => withinBudget(plan, needs));
  if (fitting.length) {
    const cheapest = fitting.reduce((best, plan) => (plan.rentPerBedMin! < best.rentPerBedMin! ? plan : best));
    return { result: "yes", text: formatPerBed(cheapest.rentPerBedMin, cheapest.rentPerBedMax) };
  }
  const low = Math.min(...priced.map((plan) => plan.rentPerBedMin!));
  const high = Math.max(...priced.map((plan) => plan.rentPerBedMax ?? plan.rentPerBedMin!));
  return { result: "no", text: `${formatPerBed(low, high)} (want ${priceRangeLabel(needs)})` };
}

function priceCheck(low: number, high: number, needs: ApartmentNeeds): CheckResult {
  const price = formatPerBed(low, high);
  return inPriceRange(low, high, needs) ? { result: "yes", text: price } : { result: "no", text: `${price} (want ${priceRangeLabel(needs)})` };
}

function bedroomCheck(counts: (number | null)[], bedrooms: number): CheckResult {
  const label = bedroomLabel(bedrooms);
  if (!counts.some((count) => count !== null)) {
    return { result: "unknown", text: "Bedrooms not listed" };
  }
  return counts.some((count) => bedroomsMatch(count, bedrooms)) ? { result: "yes", text: label } : { result: "no", text: `No ${label}` };
}

function isHiddenAsLeased(place: ComparedPlace, needs: ApartmentNeeds): boolean {
  return needs.hideFullyLeased && place.building !== undefined && isFullyLeased(place.building.listing);
}

/** Yes, no, or unknown for each thing the person chose, in the box's order: price, bedrooms, walk, then leased. */
export function checkNeeds(place: ComparedPlace, needs: ApartmentNeeds, classes: CampusClass[]): NeedCheck[] {
  if (!hasNeeds(needs)) {
    return [];
  }
  const { apartment, building } = place;
  const checks: NeedCheck[] = [];
  if (hasPriceRange(needs)) {
    const rent = rentPerPerson(apartment);
    const check: CheckResult = building ? buildingPriceCheck(building, needs) : rent === null ? { result: "unknown", text: "Price not listed" } : priceCheck(rent, rent, needs);
    checks.push({ need: "price", ...check });
  }
  if (needs.bedrooms !== null) {
    const counts = building ? rentablePlans(building, needs).map((plan) => plan.bedrooms) : [apartment.bedrooms];
    checks.push({ need: "bedrooms", ...bedroomCheck(counts, needs.bedrooms) });
  }
  if (needs.maxWalkMinutes !== null) {
    const minutes = walkMinutes(apartment, needs, classes);
    const met = minutes <= needs.maxWalkMinutes;
    checks.push({ need: "walk", result: met ? "yes" : "no", text: met ? `${minutes} min walk` : `${minutes} min walk (max ${needs.maxWalkMinutes})` });
  }
  if (isHiddenAsLeased(place, needs)) {
    checks.push({ need: "leased", result: "no", text: "Fully leased" });
  }
  return checks;
}

function yesCount(place: ComparedPlace, needs: ApartmentNeeds, classes: CampusClass[]): number {
  return checkNeeds(place, needs, classes).filter((check) => check.result === "yes").length;
}

function filledNeeds(needs: ApartmentNeeds): NeedKey[] {
  const filled: NeedKey[] = [];
  if (hasPriceRange(needs)) {
    filled.push("price");
  }
  if (needs.bedrooms !== null) {
    filled.push("bedrooms");
  }
  if (needs.maxWalkMinutes !== null) {
    filled.push("walk");
  }
  return filled;
}

/** The filled-in needs that none of these apartments meets, which "Best for you" sets aside. */
export function setAsideNeeds(places: ComparedPlace[], needs: ApartmentNeeds, classes: CampusClass[]): NeedKey[] {
  if (places.length === 0) {
    return [];
  }
  const checks = places.flatMap((place) => checkNeeds(place, needs, classes));
  return filledNeeds(needs).filter((key) => !checks.some((check) => check.need === key && check.result === "yes"));
}

/** The person's needs without the ones nobody meets, so the rest decide; e.g. no 5+ beds anywhere leaves just the price. */
function needsToWeigh(places: ComparedPlace[], needs: ApartmentNeeds, classes: CampusClass[]): ApartmentNeeds {
  const setAside = setAsideNeeds(places, needs, classes);
  return {
    ...needs,
    minRentPerBed: setAside.includes("price") ? null : needs.minRentPerBed,
    maxRentPerBed: setAside.includes("price") ? null : needs.maxRentPerBed,
    bedrooms: setAside.includes("bedrooms") ? null : needs.bedrooms,
    maxWalkMinutes: setAside.includes("walk") ? null : needs.maxWalkMinutes,
  };
}

/** The lowest per-bed rent among the layouts that meet the price (and bedrooms) asked for, or Infinity when none do. */
function rentInRange(place: ComparedPlace, needs: ApartmentNeeds): number {
  const { apartment, building } = place;
  if (!building) {
    return rentPerPerson(apartment) ?? Infinity;
  }
  const fitting = rentablePlans(building, needs).filter((plan) => hasBedrooms(plan, needs.bedrooms) && withinBudget(plan, needs));
  const prices = fitting.map((plan) => plan.rentPerBedMin).filter((price) => price !== null);
  return prices.length ? Math.min(...prices) : (building.details.rentPerPersonFrom ?? Infinity);
}

/**
 * Best fit first, judged only on what the person filled in and at least one apartment meets: the most
 * of those met, then (for a tie) the cheaper rent in range when a price range counts, otherwise the
 * shorter walk. While "Hide fully leased" is on, fully leased apartments go last unless all are leased.
 */
export function rankByFit(places: ComparedPlace[], needs: ApartmentNeeds, classes: CampusClass[]): ComparedPlace[] {
  const weighed = needsToWeigh(places, needs, classes);
  const priceCounts = hasPriceRange(weighed);
  const someOpen = places.some((place) => !isHiddenAsLeased(place, needs));
  const scored = places.map((place) => ({
    place,
    leasedLast: someOpen && isHiddenAsLeased(place, needs) ? 1 : 0,
    fits: yesCount(place, weighed, classes),
    walk: walkMinutes(place.apartment, weighed, classes),
    rent: priceCounts ? rentInRange(place, weighed) : (rentPerPerson(place.apartment) ?? Infinity),
  }));
  scored.sort(
    (a, b) =>
      a.leasedLast - b.leasedLast || b.fits - a.fits || (priceCounts ? a.rent - b.rent || a.walk - b.walk : a.walk - b.walk || a.rent - b.rent),
  );
  return scored.map((entry) => entry.place);
}

/** The apartment to badge "Best for you", or null when nothing is chosen or no apartment meets any need. */
export function bestFitId(places: ComparedPlace[], needs: ApartmentNeeds, classes: CampusClass[]): string | null {
  const weighed = needsToWeigh(places, needs, classes);
  if (!hasNeeds(weighed)) {
    return null;
  }
  const [best] = rankByFit(places, needs, classes);
  return best && yesCount(best, weighed, classes) > 0 ? best.apartment.id : null;
}

/** "None of your saved apartments has 5+ bed, so …", or null when nothing was set aside. */
export function describeSetAside(setAside: NeedKey[], needs: ApartmentNeeds): string | null {
  if (setAside.length === 0) {
    return null;
  }
  const phrases = setAside.map((key): [string, string] => {
    if (key === "price") {
      const label = priceRangeLabel(needs);
      if (needs.maxRentPerBed === null) {
        return ["is", label];
      }
      return ["is", needs.minRentPerBed === null ? label.toLowerCase() : `in the ${label} range`];
    }
    if (key === "bedrooms") {
      return needs.bedrooms === 0 ? ["is", "a studio"] : ["has", bedroomLabel(needs.bedrooms!)];
    }
    return ["is", `within a ${needs.maxWalkMinutes} min walk${needs.walkTo === "classes" ? " of your classes" : ""}`];
  });
  // "is $1,500 and up or within a 5 min walk": a verb is only repeated when it changes.
  const words = phrases.map(([verb, rest], index) => (index > 0 && phrases[index - 1][0] === verb ? rest : `${verb} ${rest}`));
  const joined = words.length === 1 ? words[0] : `${words.slice(0, -1).join(", ")}${words.length > 2 ? "," : ""} or ${words.at(-1)}`;
  return `None of your saved apartments ${joined}, so “Best for you” is based on your other choices.`;
}
