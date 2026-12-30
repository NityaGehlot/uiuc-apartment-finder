import { amenityLabels } from "./amenities.ts";
import { landlordUtilities } from "./landlordUtilities.ts";
import { type CostAdjustments, NO_ADJUSTMENTS, trueCostOfPlans } from "./trueCost.ts";
import { type Apartment, rentPerPerson } from "./apartment.ts";
import { type BuildingWithDetails, buildingLink } from "./apartmentBuilding.ts";
import { formatPerBed, isFullyLeased, isLeased, rentPerBedRange } from "./listings.ts";
import { averageWalkMinutes, type CampusClass } from "./myClasses.ts";

/**
 * A building someone saved, as stored in users/{uid}/savedBuildings. The name and address are kept
 * with it, so the saved list still reads sensibly even if a building later drops off the map.
 */
export interface SavedBuilding {
  buildingId: string;
  name: string;
  address: string;
  /** Milliseconds since 1970; the list starts in the order things were saved. */
  savedAt: number;
  /** The person's own costs for it (utilities included in rent, parking, fees), when they've adjusted them. */
  costs?: CostAdjustments;
}

/** A saved building joined with what the map currently knows about it (link, landlord, location). */
export interface SavedBuildingView extends SavedBuilding {
  building: BuildingWithDetails | null;
}

/**
 * Building ids contain spaces and "|" ("seven07|707 south fourth street"); Firestore document ids
 * can't contain "/", so the id is encoded to be safe for any address.
 */
export function savedDocumentId(buildingId: string): string {
  return encodeURIComponent(buildingId);
}

export function toSavedBuilding(building: BuildingWithDetails, savedAt: number): SavedBuilding {
  return { buildingId: building.id, name: building.name, address: building.address, savedAt };
}

/** Only the fields stored in the database, which its rules insist on; a view's map building isn't one. */
export function storedFields({ buildingId, name, address, savedAt, costs }: SavedBuilding): SavedBuilding {
  return { buildingId, name, address, savedAt, ...(costs ? { costs } : {}) };
}

/** In the order they were saved, each paired with the building on the map when it's still there. */
export function savedBuildingViews(saved: SavedBuilding[], buildingsById: Map<string, BuildingWithDetails>): SavedBuildingView[] {
  return [...saved]
    .sort((a, b) => a.savedAt - b.savedAt)
    .map((entry) => ({ ...entry, building: buildingsById.get(entry.buildingId) ?? null }));
}

/** "2–4", or "3" when every plan is the same; undefined when no plan says. */
function rangeLabel(values: (number | null)[]): string | undefined {
  const known = values.filter((value) => value !== null);
  if (known.length === 0) {
    return undefined;
  }
  const [low, high] = [Math.min(...known), Math.max(...known)];
  return low === high ? low.toLocaleString("en-US") : `${low.toLocaleString("en-US")}–${high.toLocaleString("en-US")}`;
}

function lowest(values: (number | null)[]): number | null {
  const known = values.filter((value) => value !== null);
  return known.length ? Math.min(...known) : null;
}

/** What Compare's Available row says when every floor plan is taken. */
export const LEASED = "Leased";

/** When a building's floor plans are available, "Leased" when none are left, or "" when its page doesn't say. */
function availability(building: BuildingWithDetails): string {
  const plans = building.listing?.floorPlans ?? [];
  const open = plans.filter((plan) => !isLeased(plan)).map((plan) => plan.available).filter((term) => term !== null);
  if (open.length) {
    return [...new Set(open)].join(", ");
  }
  return isFullyLeased(building.listing) ? LEASED : "";
}

/**
 * A saved building as an apartment in the Compare table: one per building, using its cheapest open
 * floor plan for the rent and ranges for everything else.
 */
export function savedBuildingToApartment(building: BuildingWithDetails, costs: CostAdjustments = NO_ADJUSTMENTS): Apartment {
  const plans = building.listing?.floorPlans ?? [];
  const perBed = rentPerBedRange(building.listing);
  const rent = perBed?.min ?? building.details.rentPerPersonFrom ?? null;
  return {
    id: `saved:${building.id}`,
    savedBuildingId: building.id,
    source: building.landlord ?? "Saved from the map",
    title: building.name,
    address: building.address,
    latitude: building.latitude,
    longitude: building.longitude,
    monthlyRent: rent,
    rentIsPerPerson: true,
    bedrooms: lowest(plans.map((plan) => plan.bedrooms)),
    bathrooms: lowest(plans.map((plan) => plan.bathrooms)),
    squareFeet: lowest(plans.map((plan) => plan.squareFeetMin)),
    available: availability(building),
    petPolicy: building.details.pets ?? "",
    listingUrl: buildingLink(building).url,
    photoUrl: null,
    labels: {
      listedRent: perBed ? `From ${formatPerBed(perBed.min, null)}` : undefined,
      bedrooms: rangeLabel(plans.map((plan) => plan.bedrooms)) ?? building.details.bedrooms,
      bathrooms: rangeLabel(plans.map((plan) => plan.bathrooms)),
      squareFeet: rangeLabel(plans.flatMap((plan) => [plan.squareFeetMin, plan.squareFeetMax])),
    },
    trueCost: trueCostOfPlans(plans, costs, landlordUtilities(building)),
    ...(building.listing?.amenities?.length ? { amenities: amenityLabels(building.listing.amenities) } : {}),
  };
}

export type SavedSort = "added" | "newest" | "name" | "rent" | "walk";

/** Sorts the Saved list. Apartments missing a rent or walking time go last, in the order they were saved. */
export function sortSavedViews(views: SavedBuildingView[], sort: SavedSort, classes: CampusClass[]): SavedBuildingView[] {
  const byNumber = (value: (view: SavedBuildingView) => number | null) => {
    const known = views.filter((view) => value(view) !== null).sort((a, b) => value(a)! - value(b)!);
    return [...known, ...views.filter((view) => value(view) === null)];
  };
  switch (sort) {
    case "newest":
      return [...views].reverse();
    case "name":
      return [...views].sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
    case "rent":
      return byNumber((view) => (view.building ? rentPerPerson(savedBuildingToApartment(view.building)) : null));
    case "walk":
      return byNumber((view) => (view.building ? averageWalkMinutes(view.building, classes) : null));
    default:
      return views;
  }
}
