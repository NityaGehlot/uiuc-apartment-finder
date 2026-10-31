/**
 * Finds a street-level photo of each apartment building from Mapillary and saves the best one's ID
 * to public/data/building-photos.json. Free, and it doesn't use Firecrawl credits.
 * Run with: npm run fetch-photos
 * Needs a free token in .env: MAPILLARY_TOKEN (mapillary.com/dashboard/developers).
 * A photo that turns out to be bad can be hidden with "hidePhoto": true in building-details.json.
 */
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { ApartmentBuilding } from "../src/apartmentBuilding.ts";
import type { BuildingPhoto } from "../src/buildingPhoto.ts";
import { saveDataFile } from "./overpass.ts";
import { type NearbyPhoto, pickBestPhoto } from "./photoPicker.ts";

/** How far around a building to look, in degrees (about 90 meters). */
const SEARCH_RADIUS = 0.0008;
const PAUSE_BETWEEN_REQUESTS_MS = 200;

if (existsSync(".env")) {
  process.loadEnvFile(".env");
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

async function nearbyPhotos(building: ApartmentBuilding, token: string): Promise<NearbyPhoto[]> {
  const { latitude, longitude } = building;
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
    return [{
      id: image.id,
      latitude: photoLatitude,
      longitude: photoLongitude,
      capturedAt: image.captured_at,
      compassAngle,
      isPanorama: image.is_pano === true,
      creator: image.creator?.username ?? null,
    }];
  });
}

async function main(): Promise<void> {
  const token = process.env.MAPILLARY_TOKEN?.trim();
  if (!token || token.startsWith("paste")) {
    console.log("Add MAPILLARY_TOKEN to .env first (free at mapillary.com/dashboard/developers).");
    process.exitCode = 1;
    return;
  }
  const { buildings } = JSON.parse(await readFile("public/data/apartment-buildings.json", "utf8")) as { buildings: ApartmentBuilding[] };
  const photos: Record<string, BuildingPhoto> = {};
  let failures = 0;
  for (const building of buildings) {
    try {
      const best = pickBestPhoto(await nearbyPhotos(building, token), building);
      if (best) {
        photos[building.id] = { imageId: best.id, year: new Date(best.capturedAt).getFullYear(), creator: best.creator };
      }
    } catch (error) {
      failures++;
      console.log(`  ${building.name}: couldn't search (${(error as Error).message})`);
    }
    await new Promise((resolve) => setTimeout(resolve, PAUSE_BETWEEN_REQUESTS_MS));
  }
  console.log(`${Object.keys(photos).length} of ${buildings.length} buildings have a photo; ${failures} searches failed.`);
  await saveDataFile("building-photos.json", { source: "Mapillary (CC BY-SA)", photos });
}

await main();
