/**
 * Downloads apartment buildings around campus from OpenStreetMap (name, address, website,
 * landlord, floors) and saves them to public/data/apartment-buildings.json for the map.
 * Run with: npm run fetch-apartments (only needed when buildings change).
 */
import { CAMPUS_AREA, downloadFromOverpass, saveDataFile } from "./overpass.ts";
import { parseApartmentBuildings } from "./parseOverpass.ts";

const QUERY = `[out:json][timeout:90];
(way["building"~"^(apartments|residential)$"](${CAMPUS_AREA});relation["building"~"^(apartments|residential)$"](${CAMPUS_AREA}););
out tags center;`;

const buildings = parseApartmentBuildings(await downloadFromOverpass(QUERY));
await saveDataFile("apartment-buildings.json", { buildings });
const named = buildings.filter((b) => !b.addressOnly).length;
console.log(`${buildings.length} apartment buildings (${named} named, ${buildings.length - named} by address), ${buildings.filter((b) => b.website).length} with a website`);
