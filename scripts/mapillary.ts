/**
 * Searching Mapillary (free street-level photos, CC BY-SA) around a spot, for `npm run fetch-photos`
 * and `npm run fetch-place-photos`. Needs a free token in .env: MAPILLARY_TOKEN
 * (mapillary.com/dashboard/developers).
 */
import { existsSync } from "node:fs";
import type { LatLng } from "../src/distance.ts";
import type { NearbyPhoto } from "./photoPicker.ts";

/** How far around a spot to look, in degrees (about 90 meters). */
const SEARCH_RADIUS = 0.0008;
/** A pause between searches, to go easy on Mapillary. */
export const PAUSE_BETWEEN_REQUESTS_MS = 200;

if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

/** The token from .env, or null (after saying how to get one) when it's missing. */
export function mapillaryToken(): string | null {
  const token = process.env.MAPILLARY_TOKEN?.trim();
  if (!token || token.startsWith("paste")) {
    console.log("Add MAPILLARY_TOKEN to .env first (free at mapillary.com/dashboard/developers).");
    process.exitCode = 1;
    return null;
  }
  return token;
}

interface MapillaryImage {
  id: string;
  captured_at: number;
  compass_angle?: number;
  computed_compass_angle?: number;
  computed_geometry?: { coordinates: [number, number] };
  is_pano?: boolean;
  creator?: { username?: string };
}

/** The photos taken within about 90 meters of a spot, with where each was taken and which way it faces. */
export async function nearbyPhotos({ latitude, longitude }: LatLng, token: string): Promise<NearbyPhoto[]> {
  const bbox = [longitude - SEARCH_RADIUS, latitude - SEARCH_RADIUS, longitude + SEARCH_RADIUS, latitude + SEARCH_RADIUS].join(",");
  const fields = "id,captured_at,compass_angle,computed_compass_angle,computed_geometry,is_pano,creator";
  const url = `https://graph.mapillary.com/images?fields=${fields}&bbox=${bbox}&limit=500&access_token=${encodeURIComponent(token)}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const { data } = (await response.json()) as { data: MapillaryImage[] };
  return data.flatMap((image) => {
    const compassAngle = image.computed_compass_angle ?? image.compass_angle;
    if (!image.computed_geometry || compassAngle === undefined) {
      return [];
    }
    const [photoLongitude, photoLatitude] = image.computed_geometry.coordinates;
    return [
      {
        id: image.id,
        latitude: photoLatitude,
        longitude: photoLongitude,
        capturedAt: image.captured_at,
        compassAngle,
        isPanorama: image.is_pano === true,
        creator: image.creator?.username ?? null,
      },
    ];
  });
}
