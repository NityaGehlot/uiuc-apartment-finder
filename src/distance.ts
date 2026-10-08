export interface LatLng {
  latitude: number;
  longitude: number;
}

/** Champaign, Urbana, and Savoy: the map's panning limits and the area listings must be in. */
export const CHAMPAIGN_URBANA_BOUNDS = { south: 40.03, west: -88.4, north: 40.2, east: -88.08 };

export function isInChampaignUrbana(place: LatLng): boolean {
  const { south, west, north, east } = CHAMPAIGN_URBANA_BOUNDS;
  return place.latitude >= south && place.latitude <= north && place.longitude >= west && place.longitude <= east;
}

/** Center of the Main Quad, used as "campus" until students import their own class schedule. */
export const MAIN_QUAD: LatLng = { latitude: 40.1075, longitude: -88.2272 };

const EARTH_RADIUS_METERS = 6_371_000;
const METERS_PER_MILE = 1609.34;
/** An average walking pace of about 3 mph. */
const WALKING_METERS_PER_MINUTE = 80;
/** Streets add distance compared to a straight line; 1.3 is a common rule of thumb for city grids. */
const STREET_DETOUR_FACTOR = 1.3;

/** Straight-line ("as the crow flies") distance in meters, using the haversine formula. */
export function straightLineMeters(from: LatLng, to: LatLng): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeChange = toRadians(to.latitude - from.latitude);
  const longitudeChange = toRadians(to.longitude - from.longitude);
  const a =
    Math.sin(latitudeChange / 2) ** 2 +
    Math.cos(toRadians(from.latitude)) * Math.cos(toRadians(to.latitude)) * Math.sin(longitudeChange / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(a));
}

/** Estimated walking time in minutes, allowing for streets not being a straight line. */
export function estimatedWalkingMinutes(from: LatLng, to: LatLng): number {
  return Math.round((straightLineMeters(from, to) * STREET_DETOUR_FACTOR) / WALKING_METERS_PER_MINUTE);
}

export function metersToMiles(meters: number): number {
  return meters / METERS_PER_MILE;
}
