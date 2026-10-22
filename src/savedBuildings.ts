import type { BuildingWithDetails } from "./apartmentBuilding.ts";

/**
 * A building someone saved, as stored in users/{uid}/savedBuildings. The name and address are kept
 * with it, so the saved list still reads sensibly even if a building later drops off the map.
 */
export interface SavedBuilding {
  buildingId: string;
  name: string;
  address: string;
  /** Milliseconds since 1970; newest saves show first. */
  savedAt: number;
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

/** Newest first, each paired with the building on the map when it's still there. */
export function savedBuildingViews(saved: SavedBuilding[], buildingsById: Map<string, BuildingWithDetails>): SavedBuildingView[] {
  return [...saved]
    .sort((a, b) => b.savedAt - a.savedAt)
    .map((entry) => ({ ...entry, building: buildingsById.get(entry.buildingId) ?? null }));
}
