/**
 * Finds a street-level photo of each apartment building from Mapillary and saves the best one's ID
 * to public/data/building-photos.json. Free, and it doesn't use Firecrawl credits.
 * Run with: npm run fetch-photos
 * Needs a free token in .env: MAPILLARY_TOKEN (mapillary.com/dashboard/developers).
 * A photo that turns out to be bad can be hidden with "hidePhoto": true in building-details.json.
 */
import { readFile } from "node:fs/promises";
import type { ApartmentBuilding } from "../src/apartmentBuilding.ts";
import type { BuildingPhoto } from "../src/buildingPhoto.ts";
import { mapillaryToken, nearbyPhotos, PAUSE_BETWEEN_REQUESTS_MS } from "./mapillary.ts";
import { saveDataFile } from "./overpass.ts";
import { pickBestPhoto } from "./photoPicker.ts";

async function main(): Promise<void> {
  const token = mapillaryToken();
  if (!token) {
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
