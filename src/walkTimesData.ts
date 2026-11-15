import type { LatLng } from "./distance.ts";
import { rememberWalks } from "./walkTimes.ts";

/**
 * Walking times along streets worked out ahead of time by `npm run build-walk-times`
 * (public/data/walk-times/): an index, and one small file per place (the Main Quad and each campus
 * building) listing the walk in meters from every apartment building. The app loads only the files
 * for the Main Quad and the person's own classes.
 */
interface WalkTimesIndex {
  /** The apartment buildings, in the same order as every file's list of meters. */
  apartmentIds: string[];
  /** The file for each place, by its name. */
  files: Record<string, string>;
}

/** The file name for a place's walks, e.g. "siebel-center-for-computer-science.json". */
export function walkTimesFileName(placeName: string): string {
  return `${placeName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.json`;
}

export interface WalkTimesLoader {
  /** Loads the walks from every apartment building to one place, once; failures leave the estimates. */
  load(placeName: string, place: LatLng, buildings: (LatLng & { id: string })[]): Promise<void>;
}

export function createWalkTimesLoader(loadFile: (fileName: string) => Promise<unknown>): WalkTimesLoader {
  let index: Promise<WalkTimesIndex | null> | null = null;
  const loaded = new Map<string, Promise<void>>();

  return {
    load(placeName, place, buildings) {
      const already = loaded.get(placeName);
      if (already) {
        return already;
      }
      const loading = (async () => {
        index ??= (loadFile("walk-times/index.json") as Promise<WalkTimesIndex>).catch(() => null);
        const files = await index;
        const fileName = files?.files[placeName];
        if (!files || !fileName) {
          return;
        }
        try {
          // For buildings, each walk also says which entry point (a door, or a corner of the outline) it ends at.
          const { meters, entrances, entrance } = (await loadFile(`walk-times/${fileName}`)) as {
            meters: (number | null)[];
            entrances?: [number, number][];
            entrance?: (number | null)[];
          };
          const byId = new Map(buildings.map((building) => [building.id, building]));
          rememberWalks(
            files.apartmentIds.flatMap((id, position) => {
              const building = byId.get(id);
              const walk = meters[position];
              const door = entrances?.[entrance?.[position] ?? -1];
              return building && typeof walk === "number"
                ? [{ from: building, to: place, meters: walk, ...(door ? { entrance: { latitude: door[0], longitude: door[1] } } : {}) }]
                : [];
            }),
          );
        } catch {
          // The estimates stay; the walk to this place just isn't along streets.
        }
      })();
      loaded.set(placeName, loading);
      return loading;
    },
  };
}
