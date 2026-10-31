/**
 * Downloads places around campus from OpenStreetMap (groceries, restaurants, bus stops, and so on)
 * and saves them to public/data/nearby-places.json. Free, with no key.
 * Run with: npm run fetch-places (a couple of times a year is plenty).
 */
import { CAMPUS_AREA, downloadFromOverpass, saveDataFile } from "./overpass.ts";
import { parseNearbyPlaces } from "./parseNearbyPlaces.ts";

const QUERY = `[out:json][timeout:90];
(
  nwr["shop"~"^(supermarket|grocery|greengrocer|laundry|chemist)$"](${CAMPUS_AREA});
  nwr["amenity"~"^(restaurant|fast_food|cafe|pharmacy|library)$"](${CAMPUS_AREA});
  nwr["leisure"~"^(fitness_centre|park)$"](${CAMPUS_AREA});
  node["highway"="bus_stop"](${CAMPUS_AREA});
);
out tags center;`;

const places = parseNearbyPlaces(await downloadFromOverpass(QUERY));
await saveDataFile("nearby-places.json", { source: "OpenStreetMap contributors (ODbL)", places });
console.log(`${places.length} places`);
