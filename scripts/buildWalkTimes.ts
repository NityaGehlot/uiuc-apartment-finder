/**
 * Works out the walk along real sidewalks, paths, and streets from every apartment building to the
 * Main Quad and to every campus building where classes meet, and saves them for the app in
 * public/data/walk-times/: an index, plus one small file per destination so the app only loads the
 * ones it needs. The street map is downloaded once from OpenStreetMap; no routing service is asked.
 * Run with: npm run build-walk-times (again after the apartment or campus building lists change).
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import type { ApartmentBuilding } from "../src/apartmentBuilding.ts";
import { MAIN_QUAD } from "../src/distance.ts";
import { type CampusBuilding, classBuildings } from "../src/myClasses.ts";
import { walkTimesFileName } from "../src/walkTimesData.ts";
import { downloadFromOverpass } from "./overpass.ts";
import { buildWalkGraph, walkMetersTo, type WalkWay } from "./walkGraph.ts";

/** A little wider than the apartments and campus, so routes near the edge can go around a block. */
const WALK_AREA = "40.075,-88.26,40.135,-88.185";
const WALKABLE =
  "footway|path|pedestrian|steps|living_street|residential|service|unclassified|tertiary|tertiary_link|secondary|secondary_link|primary|primary_link|cycleway|track";
// Outdoors only: hallways through buildings would be shortcuts the directions service (and a locked door at night) wouldn't allow.
const QUERY = `[out:json][timeout:180];
way["highway"~"^(${WALKABLE})$"]["foot"!~"^(no|private)$"]["access"!~"^(no|private)$"]["indoor"!~"."](${WALK_AREA});
out body geom qt;`;

const readJson = async <T>(path: string) => JSON.parse(await readFile(path, "utf8")) as T;
const { buildings } = await readJson<{ buildings: ApartmentBuilding[] }>("public/data/apartment-buildings.json");
const { buildings: campus } = await readJson<{ buildings: CampusBuilding[] }>("public/data/campus-buildings.json");

console.log("Downloading the sidewalk and street map from OpenStreetMap…");
const { elements } = await downloadFromOverpass(QUERY);
const ways: WalkWay[] = elements.flatMap((element) =>
  element.nodes && element.geometry?.length === element.nodes.length ? [{ nodes: element.nodes, geometry: element.geometry }] : [],
);
const graph = buildWalkGraph(ways);
console.log(`${ways.length} walkable lines, ${graph.connected.length} connected points.`);

const destinations = [{ name: "Main Quad", ...MAIN_QUAD }, ...classBuildings(campus)];
const folder = "public/data/walk-times";
await rm(folder, { recursive: true, force: true });
await mkdir(folder, { recursive: true });
const files: Record<string, string> = {};
for (const destination of destinations) {
  const fileName = walkTimesFileName(destination.name);
  if (Object.values(files).includes(fileName)) {
    continue; // Two buildings with the same name; the first one's walks stand.
  }
  const meters = walkMetersTo(graph, buildings, destination).map((walk) => (walk === null ? null : Math.round(walk)));
  await writeFile(`${folder}/${fileName}`, JSON.stringify({ meters }) + "\n");
  files[destination.name] = fileName;
}
await writeFile(
  `${folder}/index.json`,
  JSON.stringify(
    {
      fetchedAt: new Date().toISOString(),
      source: "Shortest walks along OpenStreetMap sidewalks, paths, and streets (ODbL)",
      apartmentIds: buildings.map((building) => building.id),
      files,
    },
    null,
    2,
  ) + "\n",
);
console.log(`Saved walks from ${buildings.length} apartment buildings to ${Object.keys(files).length} places in ${folder}.`);
