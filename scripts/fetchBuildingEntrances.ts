/**
 * Downloads where you can walk into each campus building (its doors, or its outline when no doors are
 * mapped) from OpenStreetMap into public/data/building-entrances.json, so walks to classes end at the
 * closest way in rather than the building's middle. Run with: npm run fetch-entrances, then
 * npm run build-walk-times.
 */
import { readFile, writeFile } from "node:fs/promises";
import { type CampusBuilding, classBuildings } from "../src/myClasses.ts";
import { buildingEntrances } from "./buildingEntrances.ts";
import { downloadFromOverpass } from "./overpass.ts";

/** The same area the walks cover, so buildings near the edge of campus are included. */
const AREA = "40.075,-88.26,40.135,-88.185";
// Named buildings (with their outlines and points), the ways that make up buildings drawn as several
// outlines, and every door on any of them.
const QUERY = `[out:json][timeout:180];
(way["building"]["name"](${AREA}); relation["building"]["name"](${AREA});)->.buildings;
.buildings out body geom qt;
way(r.buildings)->.parts;
.parts out body qt;
(node(w.buildings)["entrance"]; node(w.parts)["entrance"];);
out body qt;`;

const { buildings: campus } = JSON.parse(await readFile("public/data/campus-buildings.json", "utf8")) as { buildings: CampusBuilding[] };
const wanted = classBuildings(campus);

console.log("Downloading campus buildings' doors and outlines from OpenStreetMap…");
const { elements } = await downloadFromOverpass(QUERY);
const entrances = buildingEntrances(elements, wanted);
const withDoors = Object.values(entrances).filter((building) => building.doors.length > 0).length;
await writeFile(
  "public/data/building-entrances.json",
  JSON.stringify({ fetchedAt: new Date().toISOString(), source: "OpenStreetMap contributors (ODbL)", buildings: entrances }) + "\n",
);
console.log(`${Object.keys(entrances).length} of ${wanted.length} class buildings found; ${withDoors} have doors mapped, the rest use their outline.`);
