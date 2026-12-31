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

/** UIUC residence halls occasionally get tagged as apartments; their links go to University Housing. */
const UNIVERSITY_HOUSING = /housing\.illinois\.edu/i;

/** Fraternity and sorority houses are sometimes tagged as apartments, but aren't leased to the public. */
const GREEK_HOUSE_NAME = /fraternity|sorority|\b(alpha|beta|gamma|delta|epsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|omicron|pi|rho|sigma|tau|upsilon|phi|chi|psi|omega)\b/i;

/** "South Fifth Street" -> "S Fifth St", for naming buildings that only have an address. */
const STREET_ABBREVIATIONS: [RegExp, string][] = [
  [/\bNorth\b/g, "N"],
  [/\bSouth\b/g, "S"],
  [/\bEast\b/g, "E"],
  [/\bWest\b/g, "W"],
  [/\bStreet\b/g, "St"],
  [/\bAvenue\b/g, "Ave"],
  [/\bDrive\b/g, "Dr"],
  [/\bCourt\b/g, "Ct"],
  [/\bBoulevard\b/g, "Blvd"],
  [/\bPlace\b/g, "Pl"],
  [/\bRoad\b/g, "Rd"],
];

export function shortAddress(houseNumber: string, street: string): string {
  return STREET_ABBREVIATIONS.reduce((text, [pattern, short]) => text.replace(pattern, short), `${houseNumber} ${street}`);
}

/** Wright Street, which divides Champaign (west) from Urbana (east) around campus. */
const WRIGHT_STREET_LONGITUDE = -88.2288;

function cityAt(longitude: number): string {
  return longitude > WRIGHT_STREET_LONGITUDE ? "Urbana" : "Champaign";
}

/**
 * Turns an Overpass response into apartment buildings with whatever details OpenStreetMap has.
 * Named buildings come in as they are; unnamed ones tagged "apartments" with a full street address
 * are kept too, named by their short address (many Campustown buildings are known that way).
 */
export function parseApartmentBuildings(response: OverpassResponse): ApartmentBuilding[] {
  const buildingsById = new Map<string, ApartmentBuilding>();
  for (const element of response.elements) {
    const tags = element.tags ?? {};
    const houseNumber = tags["addr:housenumber"]?.trim();
    const street = tags["addr:street"]?.trim();
    const givenName = tags.name?.trim();
    const isUniversityHall = UNIVERSITY_HOUSING.test(tags.website ?? "") || /^University of Illinois/i.test(tags.operator ?? "");
    const isApartment = givenName ? APARTMENT_KINDS.test(tags.building ?? "") : tags.building === "apartments";
    const name = givenName || (houseNumber && street ? shortAddress(houseNumber, street) : undefined);
    if (!name || !element.center || !isApartment || GREEK_HOUSE_NAME.test(name) || isUniversityHall) {
      continue;
    }
    const address = [houseNumber, street].filter(Boolean).join(" ");
    // Some buildings are mapped in several parts; name plus address identifies one building.
    const id = `${name}|${address}`.toLowerCase();
    if (buildingsById.has(id)) {
      continue;
    }
    const floors = Number(tags["building:levels"]);
    buildingsById.set(id, {
      id,
      name,
      addressOnly: !givenName,
      address: address ? `${address}, ${tags["addr:city"] ?? cityAt(element.center.lon)}` : "",
      latitude: round(element.center.lat),
      longitude: round(element.center.lon),
      website: tags.website ?? tags["contact:website"] ?? null,
      landlord: tags.operator ?? null,
      floors: Number.isFinite(floors) && floors > 0 ? floors : null,
    });
  }
  return [...buildingsById.values()].sort((a, b) => a.name.localeCompare(b.name));
}
