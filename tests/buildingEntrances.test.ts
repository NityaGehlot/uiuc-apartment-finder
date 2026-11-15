import { describe, expect, it } from "vitest";
import { buildingEntrances, MAX_OUTLINE_POINTS } from "../scripts/buildingEntrances.ts";
import type { OverpassElement } from "../scripts/overpass.ts";

/** A square building: its corners, as OpenStreetMap lists them (the first again at the end). */
const square = (south: number, west: number) => [
  { lat: south, lon: west },
  { lat: south, lon: west + 0.001 },
  { lat: south + 0.001, lon: west + 0.001 },
  { lat: south + 0.001, lon: west },
  { lat: south, lon: west },
];

const elements: OverpassElement[] = [
  { type: "way", id: 10, tags: { building: "university", name: "Siebel Center for Computer Science" }, nodes: [1, 2, 3, 4, 1], geometry: square(40.1, -88.22) },
  { type: "node", id: 2, lat: 40.1, lon: -88.219, tags: { entrance: "main" } },
  { type: "node", id: 3, lat: 40.101, lon: -88.219, tags: { entrance: "exit" } },
  { type: "node", id: 4, lat: 40.101, lon: -88.22, tags: { entrance: "yes", access: "private" } },
  { type: "way", id: 20, tags: { building: "yes", name: "Armory" }, nodes: [5, 6, 7, 8, 5], geometry: square(40.2, -88.3) },
  { type: "way", id: 30, tags: { building: "yes", name: "Somewhere Else" }, nodes: [9, 9], geometry: square(40.3, -88.4) },
];

describe("buildingEntrances", () => {
  const result = buildingEntrances(elements, [
    { name: "Siebel Center for Computer Science", latitude: 40.1005, longitude: -88.2195 },
    { name: "Armory", latitude: 40.2005, longitude: -88.2995 },
    { name: "Not In OpenStreetMap", latitude: 40, longitude: -88 },
  ]);

  it("keeps a building's doors people can walk in, not exit-only or private ones", () => {
    expect(result["Siebel Center for Computer Science"].doors).toEqual([[40.1, -88.219]]);
  });

  it("keeps the outline of a building with no doors mapped, without repeating its first corner", () => {
    expect(result.Armory.doors).toEqual([]);
    expect(result.Armory.outline).toHaveLength(4);
  });

  it("leaves out buildings nobody has classes in, and ones OpenStreetMap doesn't have", () => {
    expect(Object.keys(result).sort()).toEqual(["Armory", "Siebel Center for Computer Science"]);
  });

  it("keeps big outlines short enough to walk to quickly", () => {
    const geometry = Array.from({ length: 200 }, (_, index) => ({ lat: 40 + Math.sin(index / 32) / 1000, lon: -88 + Math.cos(index / 32) / 1000 }));
    const big = buildingEntrances([{ type: "way", id: 1, tags: { building: "yes", name: "Big" }, nodes: geometry.map((_, index) => index + 100), geometry }], [
      { name: "Big", latitude: 40, longitude: -88 },
    ]);
    expect(big.Big.outline.length).toBeLessThanOrEqual(MAX_OUTLINE_POINTS);
  });

  it("finds doors on buildings drawn as several outlines (OpenStreetMap relations)", () => {
    const relation = buildingEntrances(
      [
        { type: "relation", id: 5, tags: { building: "yes", name: "Armory" }, members: [{ type: "way", ref: 50, role: "outer", geometry: square(40.2, -88.3) }] },
        { type: "way", id: 50, nodes: [60, 61, 62, 63, 60] },
        { type: "node", id: 61, lat: 40.2, lon: -88.299, tags: { entrance: "main" } },
      ],
      [{ name: "Armory", latitude: 40.2005, longitude: -88.2995 }],
    );
    expect(relation.Armory.doors).toEqual([[40.2, -88.299]]);
    expect(relation.Armory.outline).toHaveLength(4);
  });
});

describe("buildings that share a name", () => {
  it("only uses the one at our building's location, not another one across town", () => {
    const twoCulvers = buildingEntrances(
      [
        { type: "way", id: 1, tags: { building: "yes", name: "Culver's" }, nodes: [1, 2, 3, 4, 1], geometry: square(40.1, -88.22) },
        { type: "way", id: 2, tags: { building: "yes", name: "Culver's" }, nodes: [5, 6, 7, 8, 5], geometry: square(40.13, -88.19) },
        { type: "node", id: 6, lat: 40.13, lon: -88.189, tags: { entrance: "main" } },
      ],
      [{ name: "Culver's", latitude: 40.1005, longitude: -88.2195 }],
    );
    expect(twoCulvers["Culver's"].doors).toEqual([]);
    expect(twoCulvers["Culver's"].outline.every(([lat]) => lat < 40.11)).toBe(true);
  });
});
