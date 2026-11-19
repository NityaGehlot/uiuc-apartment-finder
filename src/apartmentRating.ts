import type { BuildingWithDetails } from "./apartmentBuilding.ts";
import type { ApartmentNeeds } from "./apartmentNeeds.ts";
import type { CampusClass } from "./myClasses.ts";
import { checkNeeds, type ComparedPlace } from "./needsFit.ts";
import { savedBuildingToApartment } from "./savedBuildings.ts";

/**
 * "Apartment Finder's rating for you": how well an apartment fits what someone is looking for, out of
 * 10. It's worked out from the same checks as Compare's "Fits your needs" column, so the two always
 * agree, and only from things we know: a need we have no data for is listed, not guessed. The AI's
 * short message (written in the person's own browser) is given only these facts.
 */
export interface RatingForYou {
  /** Out of 10, from the needs we can check; null when we can't check any. */
  score: number | null;
  met: string[];
  missed: string[];
  /** Needs this apartment has no data for, e.g. "Price not listed". */
  unknown: string[];
}

/** The rating, or null when the person hasn't filled in anything they're looking for. */
export function ratingForYou(place: ComparedPlace, needs: ApartmentNeeds, classes: CampusClass[]): RatingForYou | null {
  const checks = checkNeeds(place, needs, classes);
  if (checks.length === 0) {
    return null;
  }
  const textsFor = (result: "yes" | "no" | "unknown") => checks.filter((check) => check.result === result).map((check) => check.text);
  const met = textsFor("yes");
  const missed = textsFor("no");
  const known = met.length + missed.length;
  return { score: known ? Math.round((10 * met.length) / known) : null, met, missed, unknown: textsFor("unknown") };
}

/** The rating for a building on the map, seen exactly as Compare sees it once it's saved. */
export function buildingRating(building: BuildingWithDetails, needs: ApartmentNeeds, classes: CampusClass[]): RatingForYou | null {
  return ratingForYou({ apartment: savedBuildingToApartment(building), building }, needs, classes);
}

/** Everything the AI may use to write its message, one fact a line; it's told not to add anything else. */
export function ratingFacts(apartmentName: string, rating: RatingForYou): string {
  return [
    `Apartment: ${apartmentName}`,
    `Rating for you: ${rating.score === null ? "not enough information" : `${rating.score}/10`}`,
    rating.met.length ? `Matches: ${rating.met.join("; ")}` : "",
    rating.missed.length ? `Doesn't match: ${rating.missed.join("; ")}` : "",
    rating.unknown.length ? `Not in our data (don't guess): ${rating.unknown.join("; ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
