import type { RouteProfile } from "./classTravel.ts";
import type { LatLng } from "./distance.ts";

/**
 * OpenStreetMap directions from FOSSGIS (routing.openstreetmap.de) for walking, biking, and driving:
 * free, no key. Their rules: credit them with a link to fix the map, at most one request a second, and
 * light use only, so the app only asks for the routes of an apartment someone opens. Walking times
 * shown around the app come from public/data/walk-times instead (npm run build-walk-times).
 */
export const ROUTING_URL = "https://routing.openstreetmap.de";

/** Each profile is its own server, and the car one calls itself "driving". */
const SERVICE_PATHS: Record<RouteProfile, string> = { foot: "routed-foot/route/v1/foot", bike: "routed-bike/route/v1/bike", car: "routed-car/route/v1/driving" };

type Position = [number, number];
type FetchFn = (url: string) => Promise<Response>;

const position = (place: LatLng) => `${place.longitude},${place.latitude}`;

/** One walk the service measured along streets, in meters. */
export interface MeasuredWalk {
  from: LatLng;
  to: LatLng;
  meters: number;
  /** The building's door (or edge) the walk ends at, when it isn't the building's middle. */
  entrance?: LatLng;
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

/** The route between two places on foot, by bike, or by car: the path to draw, its length, and its time; null when there isn't one. */
export async function fetchRoute(
  profile: RouteProfile,
  from: LatLng,
  to: LatLng,
  fetchFn: FetchFn = fetch,
): Promise<{ meters: number; seconds: number; path: Position[] } | null> {
  const body = await getJson(`${ROUTING_URL}/${SERVICE_PATHS[profile]}/${position(from)};${position(to)}?overview=full&geometries=geojson`, fetchFn);
  const route = (body?.routes as { distance: number; duration: number; geometry: { coordinates: Position[] } }[] | undefined)?.[0];
  return route ? { meters: route.distance, seconds: route.duration, path: route.geometry.coordinates } : null;
}
