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

interface OverpassElement {
  center?: { lat: number; lon: number };
  tags?: Partial<Record<string, string>>;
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
export function parseOverpassBuildings(response: { elements: OverpassElement[] }): CampusBuilding[] {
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
