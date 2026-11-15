/** Shared code for downloading data from OpenStreetMap's Overpass API and saving it for the app. */
import { mkdir, writeFile } from "node:fs/promises";

/** South, west, north, east: campus plus Campustown and downtown Urbana. */
export const CAMPUS_AREA = "40.085,-88.25,40.125,-88.195";

/** Public Overpass servers are often busy, so try a few in turn. */
const OVERPASS_SERVERS = [
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

export interface OverpassElement {
  type?: "node" | "way" | "relation";
  id?: number;
  /** For a relation, such as a building drawn as several outlines (with "out geom": each way's points). */
  members?: { type: string; ref: number; role?: string; geometry?: { lat: number; lon: number }[] }[];
  /** For a single point. */
  lat?: number;
  lon?: number;
  /** For an outline such as a building. */
  center?: { lat: number; lon: number };
  tags?: Partial<Record<string, string>>;
  /** For a line (with "out geom"): its points' ids, and their positions in the same order. */
  nodes?: number[];
  geometry?: { lat: number; lon: number }[];
}

export interface OverpassResponse {
  elements: OverpassElement[];
}

export async function downloadFromOverpass(query: string): Promise<OverpassResponse> {
  for (const server of OVERPASS_SERVERS) {
    try {
      const response = await fetch(server, {
        method: "POST",
        headers: { "User-Agent": "uiuc-apartment-finder student project (CS 124)" },
        body: new URLSearchParams({ data: query }),
      });
      if (response.ok) {
        const result = (await response.json()) as { elements?: OverpassElement[]; remark?: string };
        // A busy server can answer "OK" with no results and a remark like "runtime error: timeout".
        if (result.elements?.length) {
          return { elements: result.elements };
        }
        console.log(`${server} returned no results (${result.remark ?? "no reason given"}); trying the next server.`);
        continue;
      }
      console.log(`${server} answered HTTP ${response.status}; trying the next server.`);
    } catch (error) {
      console.log(`${server} failed (${String(error)}); trying the next server.`);
    }
  }
  throw new Error("Every Overpass server was busy. Try again in a few minutes.");
}

/** Saves data for the app under public/data, with the date it was downloaded. */
export async function saveDataFile(fileName: string, data: Record<string, unknown>): Promise<void> {
  await mkdir("public/data", { recursive: true });
  const path = `public/data/${fileName}`;
  await writeFile(path, JSON.stringify({ fetchedAt: new Date().toISOString(), ...data }, null, 2) + "\n");
  console.log(`Saved ${path}`);
}
