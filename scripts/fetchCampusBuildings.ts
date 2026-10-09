/**
 * Downloads named buildings around campus from OpenStreetMap and saves them to
 * public/data/campus-buildings.json, so the map can label buildings like Google does.
 * Run with: npm run fetch-buildings (only needed when buildings change).
 */
import { CAMPUS_AREA, downloadFromOverpass, saveDataFile } from "./overpass.ts";
import { parseOverpassBuildings } from "./parseOverpass.ts";

const QUERY = `[out:json][timeout:90];
(way["building"]["name"](${CAMPUS_AREA});relation["building"]["name"](${CAMPUS_AREA}););
out tags center;`;

const buildings = parseOverpassBuildings(await downloadFromOverpass(QUERY));
await saveDataFile("campus-buildings.json", { buildings });
console.log(`${buildings.length} buildings`);
