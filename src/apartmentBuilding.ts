import type { BuildingPhoto } from "./buildingPhoto.ts";
import type { BuildingListing } from "./listings.ts";
import { formatMoney } from "./format.ts";
import type { UtilityKey } from "./trueCost.ts";

/** An apartment building from OpenStreetMap (scripts/fetchApartmentBuildings.ts). */
export interface ApartmentBuilding {
  /** Name plus address, lowercased: unique even when a complex has several buildings. */
  id: string;
  name: string;
  /** True when OpenStreetMap has no name for it, so it's named by its short address ("509 S Fifth St"). */
  addressOnly: boolean;
  /** Street address, e.g. "707 South Fourth Street, Champaign", or "" when unknown. */
  address: string;
  latitude: number;
  longitude: number;
  website: string | null;
  /** True when the building's own page was gone, so `website` is its landlord's homepage instead. */
  websiteIsLandlordHome?: boolean;
  /** The management company, e.g. "Bankier Apartments". */
  landlord: string | null;
  floors: number | null;
}

/**
 * Facts a person typed in from a building's own website (public/data/building-details.json).
 * Every field is optional, so a building can have just a website, or a full price range.
 */
export interface BuildingDetails {
  /** A corrected link, or null when a person found the building's link dead (e.g. a parked domain). */
  website?: string | null;
  landlord?: string;
  rentPerPersonFrom?: number;
  rentPerPersonTo?: number;
  /** e.g. "Studio – 4 bed" */
  bedrooms?: string;
  furnished?: string;
  utilities?: string;
  /** Utilities the landlord's site says are in the rent, so the monthly cost doesn't add them. */
  utilitiesIncluded?: UtilityKey[];
  /** Utilities the landlord's site says the tenant pays for. */
  utilitiesYouPay?: UtilityKey[];
  /** A corrected floor count, or null when OpenStreetMap's is wrong and the real one isn't known. */
  floors?: number | null;
  pets?: string;
  /** Shown in the building's panel. */
  notes?: string;
  /** How we checked the building's link; never shown. */
  ourNotes?: string;
  /** True hides a street-level photo a person found to be bad (wrong building, all trees). */
  hidePhoto?: boolean;
  /** When the details were last checked on the building's website, e.g. "2026-10-08". */
  checkedOn?: string;
}

/** A building's page on its landlord's own site, found by `npm run match-landlords` (public/data/landlord-pages.json). */
export interface LandlordPageMatch {
  landlord: string;
  url: string;
}

/**
 * Uses each matched landlord page as the building's link and records who manages it. The landlord's
 * current site is more reliable than OpenStreetMap's link, which is often years old.
 */
export function applyLandlordPages<T extends ApartmentBuilding>(buildings: T[], matches: Record<string, LandlordPageMatch>): T[] {
  return buildings.map((building) => {
    const match = matches[building.id];
    return match ? { ...building, website: match.url, landlord: match.landlord } : building;
  });
}

/** A building with any hand-entered details merged in, and its floor plans when a landlord page lists them. */
export type BuildingWithDetails = ApartmentBuilding & { details: BuildingDetails; listing?: BuildingListing; photo?: BuildingPhoto };

/**
 * Attaches hand-entered details to buildings by name (case-insensitive). A typed-in website
 * or landlord replaces OpenStreetMap's, since a person checked it more recently; a website of
 * null removes a link a person found dead.
 */
export function mergeBuildingDetails(
  buildings: ApartmentBuilding[],
  detailsByName: Record<string, BuildingDetails>,
): BuildingWithDetails[] {
  const lookup = new Map(Object.entries(detailsByName).map(([name, details]) => [name.toLowerCase(), details]));
  return buildings.map((building) => {
    const details = lookup.get(building.name.toLowerCase()) ?? {};
    return {
      ...building,
      website: details.website === undefined ? building.website : details.website,
      landlord: details.landlord ?? building.landlord,
      floors: details.floors === undefined ? building.floors : details.floors,
      details,
    };
  });
}

/** One link's result from `npm run check-links` (public/data/link-check.json). */
export interface LinkCheckResult {
  status: "ok" | "broken" | "not-found-page" | "moved" | "check-in-browser";
  /** The link that was checked; a result only applies while the building still has this link. */
  url: string;
  finalUrl: string;
  /** For a dead link: the landlord's homepage on the same site, when that still works. */
  homepageUrl?: string;
}

/**
 * Applies the latest link check: a dead link (broken, missing page, parked domain) is replaced by the
 * landlord's homepage when that still works, or dropped so the app offers a web search; links that
 * moved point at their new address.
 */
export function applyLinkCheck<T extends ApartmentBuilding>(buildings: T[], results: Record<string, LinkCheckResult>): T[] {
  return buildings.map((building) => {
    const result = results[building.id];
    if (!result || !building.website || result.url !== building.website) {
      return building; // Not checked yet, or the link was changed by hand after the check.
    }
    if (result.status === "broken" || result.status === "not-found-page") {
      return result.homepageUrl
        ? { ...building, website: result.homepageUrl, websiteIsLandlordHome: true }
        : { ...building, website: null };
    }
    if (result.status === "moved") {
      return { ...building, website: result.finalUrl };
    }
    return building;
  });
}

/** "$899 – $1,349 per person", "From $899 per person", or null when no price has been entered. */
export function formatRentRange(details: BuildingDetails): string | null {
  const dollars = formatMoney;
  const { rentPerPersonFrom: from, rentPerPersonTo: to } = details;
  if (from !== undefined && to !== undefined && to !== from) {
    return `${dollars(from)} – ${dollars(to)} per person`;
  }
  if (from !== undefined) {
    return `From ${dollars(from)} per person`;
  }
  return to !== undefined ? `Up to ${dollars(to)} per person` : null;
}

/** Whether we know a website for a building: its own, or its landlord's. */
export function hasWebsite<T extends ApartmentBuilding>(building: T): building is T & { website: string } {
  return building.website !== null && isWebLink(building.website);
}

/** Where clicking a building goes: its website, or a web search for it when no website is known. */
export function buildingLink(building: ApartmentBuilding): { url: string; label: string } {
  if (hasWebsite(building)) {
    return { url: building.website, label: building.websiteIsLandlordHome ? "Landlord's website" : "Visit website" };
  }
  const what = building.addressOnly ? "apartments" : `${building.name} apartments`;
  const query = `${what}, ${building.address || "Champaign-Urbana"}, IL`;
  return { url: `https://www.google.com/search?q=${encodeURIComponent(query)}`, label: "Search for this building" };
}

/** Google Maps' free link to the street-level view nearest a place. */
export function streetViewUrl(place: { latitude: number; longitude: number }): string {
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${place.latitude},${place.longitude}`;
}

/** Only http(s) links are opened, so a bad value in the data can't run code (e.g. "javascript:"). */
export function isWebLink(url: string): boolean {
  try {
    const { protocol } = new URL(url);
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}
