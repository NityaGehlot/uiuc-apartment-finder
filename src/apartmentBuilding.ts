/** An apartment building from OpenStreetMap (scripts/fetchApartmentBuildings.ts). */
export interface ApartmentBuilding {
  /** Name plus address, lowercased: unique even when a complex has several buildings. */
  id: string;
  name: string;
  /** Street address, e.g. "707 South Fourth Street, Champaign", or "" when unknown. */
  address: string;
  latitude: number;
  longitude: number;
  website: string | null;
  /** The management company, e.g. "Bankier Apartments". */
  landlord: string | null;
  floors: number | null;
}

/**
 * Facts a person typed in from a building's own website (public/data/building-details.json).
 * Every field is optional, so a building can have just a website, or a full price range.
 */
export interface BuildingDetails {
  website?: string;
  landlord?: string;
  rentPerPersonFrom?: number;
  rentPerPersonTo?: number;
  /** e.g. "Studio – 4 bed" */
  bedrooms?: string;
  furnished?: string;
  utilities?: string;
  pets?: string;
  notes?: string;
  /** When the details were last checked on the building's website, e.g. "2026-10-08". */
  checkedOn?: string;
}

/** A building with any hand-entered details merged in. */
export type BuildingWithDetails = ApartmentBuilding & { details: BuildingDetails };

/**
 * Attaches hand-entered details to buildings by name (case-insensitive). A typed-in website
 * or landlord replaces OpenStreetMap's, since a person checked it more recently.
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
      website: details.website ?? building.website,
      landlord: details.landlord ?? building.landlord,
      details,
    };
  });
}

/** "$899 – $1,349 per person", "From $899 per person", or null when no price has been entered. */
export function formatRentRange(details: BuildingDetails): string | null {
  const dollars = (amount: number) => `$${amount.toLocaleString("en-US")}`;
  const { rentPerPersonFrom: from, rentPerPersonTo: to } = details;
  if (from !== undefined && to !== undefined && to !== from) {
    return `${dollars(from)} – ${dollars(to)} per person`;
  }
  if (from !== undefined) {
    return `From ${dollars(from)} per person`;
  }
  return to !== undefined ? `Up to ${dollars(to)} per person` : null;
}

/** Where clicking a building goes: its website, or a web search for it when no website is known. */
export function buildingLink(building: ApartmentBuilding): { url: string; label: string } {
  if (building.website && isWebLink(building.website)) {
    return { url: building.website, label: "Visit website ↗" };
  }
  const query = `${building.name} apartments Champaign IL`;
  return { url: `https://www.google.com/search?q=${encodeURIComponent(query)}`, label: "Search for this building ↗" };
}

/** Only http(s) links are opened, so a bad value in the data can't run code (e.g. "javascript:"). */
function isWebLink(url: string): boolean {
  try {
    const { protocol } = new URL(url);
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}
