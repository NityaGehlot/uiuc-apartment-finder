/**
 * Finds a street-level photo of each nearby place (restaurants, coffee, groceries, and the rest, but
 * not bus stops) from Mapillary and saves the best one's ID to public/data/place-photos.json, keyed by placePhotoKey.
 * Photos already found are kept, so a run only searches places without one. Free.
 * Run with: npm run fetch-place-photos (after npm run fetch-places).
 * Needs a free token in .env: MAPILLARY_TOKEN (mapillary.com/dashboard/developers).
 */
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { BuildingPhoto } from "../src/buildingPhoto.ts";
import { type NearbyPlace, placePhotoKey, placesToPhotograph } from "../src/nearbyPlaces.ts";
import { mapillaryToken, nearbyPhotos, PAUSE_BETWEEN_REQUESTS_MS } from "./mapillary.ts";
import { saveDataFile } from "./overpass.ts";
import { pickBestPhoto } from "./photoPicker.ts";

async function main(): Promise<void> {
  const token = mapillaryToken();
  if (!token) {
    return;
  }
  const { places } = JSON.parse(await readFile("public/data/nearby-places.json", "utf8")) as { places: NearbyPlace[] };
  const saved = "public/data/place-photos.json";
  // Keep the photos already found, for places still on the map.
  const keys = new Set(places.map(placePhotoKey));
  const earlier = existsSync(saved) ? (JSON.parse(await readFile(saved, "utf8")) as { photos: Record<string, BuildingPhoto> }).photos : {};
  const photos: Record<string, BuildingPhoto> = Object.fromEntries(Object.entries(earlier).filter(([key]) => keys.has(key)));
  const wanted = placesToPhotograph(places, photos);
  console.log(`${Object.keys(photos).length} places already have a photo; searching the other ${wanted.length}.`);
  let failures = 0;
  for (const place of wanted) {
    try {
      const best = pickBestPhoto(await nearbyPhotos(place, token), place);
      if (best) {
        photos[placePhotoKey(place)] = { imageId: best.id, year: new Date(best.capturedAt).getFullYear(), creator: best.creator };
      }
    } catch (error) {
      failures++;
      console.log(`  ${place.name}: couldn't search (${(error as Error).message})`);
    }
    await new Promise((resolve) => setTimeout(resolve, PAUSE_BETWEEN_REQUESTS_MS));
  }
  console.log(`${Object.keys(photos).length} of ${places.length} places have a photo; ${failures} searches failed.`);
  await saveDataFile("place-photos.json", { source: "Mapillary (CC BY-SA)", photos });
}

await main();
