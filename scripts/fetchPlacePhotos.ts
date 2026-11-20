/**
 * Finds a street-level photo of each nearby place (restaurants, coffee, groceries, and the rest, but
 * not bus stops) from Mapillary and saves the best one's ID to public/data/place-photos.json, keyed by
 * placePhotoKey. Free. Run with: npm run fetch-place-photos (after npm run fetch-places).
 * Needs a free token in .env: MAPILLARY_TOKEN (mapillary.com/dashboard/developers).
 */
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
  const wanted = placesToPhotograph(places);
  const photos: Record<string, BuildingPhoto> = {};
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
  console.log(`${Object.keys(photos).length} of ${wanted.length} places have a photo; ${failures} searches failed.`);
  await saveDataFile("place-photos.json", { source: "Mapillary (CC BY-SA)", photos });
}

await main();
