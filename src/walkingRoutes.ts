import type { LatLng } from "./distance.ts";

/**
 * OpenStreetMap walking directions from FOSSGIS (routing.openstreetmap.de): free, no key, following
 * real sidewalks, paths, and streets. Their rules: credit them with a link to fix the map, at most one
 * request a second, and light use only, so the app only asks for the route of an apartment someone
 * opens. Walking times come from public/data/walk-times instead (npm run build-walk-times).
 */
export const ROUTING_URL = "https://routing.openstreetmap.de/routed-foot";

type Position = [number, number];
type FetchFn = (url: string) => Promise<Response>;

const position = (place: LatLng) => `${place.longitude},${place.latitude}`;

/** One walk the service measured along streets, in meters. */
export interface MeasuredWalk {
  from: LatLng;
  to: LatLng;
  meters: number;
}

async function getJson(url: string, fetchFn: FetchFn): Promise<Record<string, unknown> | null> {
  try {
    const response = await fetchFn(url);
    if (!response.ok) {
      return null;
    }
    const body = (await response.json()) as Record<string, unknown>;
    return body.code === "Ok" ? body : null;
  } catch {
    return null; // Offline or the service is down: callers keep the straight-line estimate.
  }
}

/** The walking route between two places, as the path to draw and its length, or null when there isn't one. */
export async function fetchRoute(from: LatLng, to: LatLng, fetchFn: FetchFn = fetch): Promise<{ meters: number; path: Position[] } | null> {
  const body = await getJson(`${ROUTING_URL}/route/v1/foot/${position(from)};${position(to)}?overview=full&geometries=geojson`, fetchFn);
  const route = (body?.routes as { distance: number; geometry: { coordinates: Position[] } }[] | undefined)?.[0];
  return route ? { meters: route.distance, path: route.geometry.coordinates } : null;
}
