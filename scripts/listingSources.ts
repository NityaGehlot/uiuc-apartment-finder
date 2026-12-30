import type { ApartmentBuilding } from "../src/apartmentBuilding.ts";
import { addressKey, sameAddress } from "./landlordPages.ts";
import type { LandlordUtilities } from "../src/landlordUtilities.ts";
import type { RawFloorPlan } from "./listingParsers.ts";

/** Reads a page's text into floor plans. */
type PageReader = (markdown: string) => RawFloorPlan[];

/** Where a landlord's floor plans are published, which decides how the script reads them. */
export type ListingSource =
  /** One page per building, found from the site's sitemap. `utilities` is for a landlord whose site says once who pays in all its buildings. */
  | { kind: "buildingPages"; landlord: string; sitemap: string; pathPrefix: string; parse: PageReader; waitForMs?: number; utilities?: LandlordUtilities }
  /** A single page listing the floor plans of all the landlord's buildings. */
  | { kind: "allBuildingsOnOnePage"; landlord: string; url: string; parse: PageReader }
  /** A building with a website of its own. `waitForMs` gives a page time to load its prices. */
  | { kind: "oneBuilding"; landlord: string; url: string; buildingName: string; parse: PageReader; waitForMs?: number };

export function sourceOrigin(source: ListingSource): string {
  return new URL(source.kind === "buildingPages" ? source.sitemap : source.url).origin;
}

/**
 * Splits a page listing many buildings into one group of plans per building on the map, matching
 * each plan's street address. Plans for buildings that aren't on the map are left out.
 */
export function plansByBuilding(plans: RawFloorPlan[], buildings: ApartmentBuilding[]): [ApartmentBuilding, RawFloorPlan[]][] {
  const byBuilding = new Map<ApartmentBuilding, RawFloorPlan[]>();
  for (const plan of plans) {
    const address = plan.building ? addressKey(plan.building) : null;
    const building = address && buildings.find((candidate) => {
      const candidateAddress = addressKey(`${candidate.address} ${candidate.name}`);
      return candidateAddress !== null && sameAddress(candidateAddress, address);
    });
    if (building) {
      byBuilding.set(building, [...(byBuilding.get(building) ?? []), plan]);
    }
  }
  return [...byBuilding];
}
