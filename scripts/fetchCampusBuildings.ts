/**
 * Downloads named buildings around campus from OpenStreetMap and saves them to
 * public/data/campus-buildings.json, so the map can label buildings like Google does.
 * Run with: npm run fetch-buildings (only needed when buildings change).
 */
import { mkdir, writeFile } from "node:fs/promises";
import { parseOverpassBuildings } from "./parseOverpass.ts";

/** South, west, north, east: campus plus Campustown and downtown Urbana. */
const AREA = "40.085,-88.25,40.125,-88.195";
const QUERY = `[out:json][timeout:90];
(way["building"]["name"](${AREA});relation["building"]["name"](${AREA}););
out tags center;`;

/** Public Overpass servers are often busy, so try a few in turn. */
const OVERPASS_SERVERS = [
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

const OUTPUT_PATH = "public/data/campus-buildings.json";

async function downloadBuildings(): Promise<unknown> {
  for (const server of OVERPASS_SERVERS) {
    try {
      const response = await fetch(server, {
        method: "POST",
        headers: { "User-Agent": "uiuc-apartment-finder student project (CS 124)" },
        body: new URLSearchParams({ data: QUERY }),
      });
      if (response.ok) {
        const result = (await response.json()) as { elements?: unknown[]; remark?: string };
        // A busy server can answer "OK" with no buildings and a remark like "runtime error: timeout".
        if (result.elements?.length) {
          return result;
        }
        console.log(`${server} returned no buildings (${result.remark ?? "no reason given"}); trying the next server.`);
        continue;
      }
      console.log(`${server} answered HTTP ${response.status}; trying the next server.`);
    } catch (error) {
      console.log(`${server} failed (${String(error)}); trying the next server.`);
    }
  }
  throw new Error("Every Overpass server was busy. Try again in a few minutes.");
}

const buildings = parseOverpassBuildings((await downloadBuildings()) as Parameters<typeof parseOverpassBuildings>[0]);
await mkdir("public/data", { recursive: true });
await writeFile(OUTPUT_PATH, JSON.stringify({ fetchedAt: new Date().toISOString(), buildings }, null, 2) + "\n");
console.log(`Saved ${buildings.length} buildings to ${OUTPUT_PATH}`);
