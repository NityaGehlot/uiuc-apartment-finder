import type { ApartmentBuilding } from "../src/apartmentBuilding.ts";
import type { OverpassResponse } from "./overpass.ts";

/** A named building with the middle of its outline, used for map labels and (later) class locations. */
export interface CampusBuilding {
  name: string;
  /** OpenStreetMap's building type, e.g. "university", "dormitory", "apartments". */
  kind: string;
  latitude: number;
  longitude: number;
  /** Lower numbers are labeled first when labels would overlap: campus buildings before houses. */
  labelPriority: number;
}

/** Building types that aren't useful landmarks to label. */
const SKIPPED_KINDS = new Set(["parking", "garage", "roof", "bridge", "no", "greenhouse", "shed"]);

/** Campus and landmark buildings first, then residence halls and apartments, then everything else. */
const PRIORITY_BY_KIND: Record<string, number> = {
  university: 0,
  college: 0,
  public: 1,
  stadium: 1,
  sports_centre: 1,
  hospital: 1,
  dormitory: 2,
  apartments: 2,
  school: 2,
};
const DEFAULT_PRIORITY = 3;

/** Turns an Overpass API response into a clean, de-duplicated list of named buildings. */
export function parseOverpassBuildings(response: OverpassResponse): CampusBuilding[] {
  const buildingsByName = new Map<string, CampusBuilding>();
  for (const element of response.elements) {
    const name = element.tags?.name?.trim();
    const kind = element.tags?.building ?? "yes";
    if (!name || name.length < 4 || !element.center || SKIPPED_KINDS.has(kind)) {
      continue;
    }
    const building: CampusBuilding = {
      name,
      kind,
      latitude: round(element.center.lat),
      longitude: round(element.center.lon),
      labelPriority: PRIORITY_BY_KIND[kind] ?? DEFAULT_PRIORITY,
    };
    // Some buildings are mapped in several parts with the same name; one label is enough.
    if (!buildingsByName.has(name)) {
      buildingsByName.set(name, building);
    }
  }
  return [...buildingsByName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Six decimal places is about 10 cm, plenty for a label. */
function round(degrees: number): number {
  return Math.round(degrees * 1e6) / 1e6;
}

/** Building types that are apartments people lease (university residence halls, tagged "dormitory", are left out). */
const APARTMENT_KINDS = /apartments|residential/;

/** Fraternity and sorority houses are sometimes tagged as apartments, but aren't leased to the public. */
const GREEK_HOUSE_NAME = /fraternity|sorority|\b(alpha|beta|gamma|delta|epsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|omicron|pi|rho|sigma|tau|upsilon|phi|chi|psi|omega)\b/i;

/** Turns an Overpass response into apartment buildings with whatever details OpenStreetMap has. */
export function parseApartmentBuildings(response: OverpassResponse): ApartmentBuilding[] {
  const buildingsById = new Map<string, ApartmentBuilding>();
  for (const element of response.elements) {
    const tags = element.tags ?? {};
    const name = tags.name?.trim();
    if (!name || !element.center || !APARTMENT_KINDS.test(tags.building ?? "") || GREEK_HOUSE_NAME.test(name)) {
      continue;
    }
    const address = [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" ");
    // Some buildings are mapped in several parts; name plus address identifies one building.
    const id = `${name}|${address}`.toLowerCase();
    if (buildingsById.has(id)) {
      continue;
    }
    const floors = Number(tags["building:levels"]);
    buildingsById.set(id, {
      id,
      name,
      address: address ? `${address}, ${tags["addr:city"] ?? "Champaign"}` : "",
      latitude: round(element.center.lat),
      longitude: round(element.center.lon),
      website: tags.website ?? tags["contact:website"] ?? null,
      landlord: tags.operator ?? null,
      floors: Number.isFinite(floors) && floors > 0 ? floors : null,
    });
  }
  return [...buildingsById.values()].sort((a, b) => a.name.localeCompare(b.name));
}
