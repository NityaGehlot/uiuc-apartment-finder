import { describe, expect, it } from "vitest";
import { straightLineMeters } from "../src/distance.ts";
import { buildWalkGraph, walkMetersTo, type WalkWay } from "../scripts/walkGraph.ts";

/**
 * A tiny made-up neighborhood: an L-shaped street A–B–C, so walking from A to C has to turn the corner,
 * plus a path that touches nothing else (like a sidewalk inside a fenced lot).
 */
const A = { lat: 40.1, lon: -88.23 };
const B = { lat: 40.1, lon: -88.22 };
const C = { lat: 40.11, lon: -88.22 };
const ways: WalkWay[] = [
  { nodes: [1, 2], geometry: [A, B] },
  { nodes: [2, 3], geometry: [B, C] },
  { nodes: [8, 9], geometry: [{ lat: 40.1, lon: -88.2201 }, { lat: 40.1001, lon: -88.2201 }] },
];
const place = (point: { lat: number; lon: number }) => ({ latitude: point.lat, longitude: point.lon });
const meters = (from: { lat: number; lon: number }, to: { lat: number; lon: number }) => straightLineMeters(place(from), place(to));

describe("walking along the street map", () => {
  it("follows the streets around the corner instead of cutting straight across", () => {
    const graph = buildWalkGraph(ways);
    const [walk] = walkMetersTo(graph, [place(A)], place(C));
    expect(walk).toBeCloseTo(meters(A, B) + meters(B, C), 0);
    expect(walk!).toBeGreaterThan(meters(A, C) + 100);
  });

  it("adds the short walk from a building to the nearest sidewalk", () => {
    const graph = buildWalkGraph(ways);
    const nearA = { latitude: 40.1003, longitude: -88.23 };
    const [walk] = walkMetersTo(graph, [nearA], place(B));
    expect(walk).toBeCloseTo(straightLineMeters(nearA, place(A)) + meters(A, B), 0);
  });

  it("only uses the connected streets, never a path cut off from everything", () => {
    const graph = buildWalkGraph(ways);
    // This spot is closest to the cut-off path, but has to join the real streets at B.
    const besideCutOffPath = { latitude: 40.10005, longitude: -88.2201 };
    const [walk] = walkMetersTo(graph, [besideCutOffPath], place(C));
    expect(walk).toBeCloseTo(straightLineMeters(besideCutOffPath, place(B)) + meters(B, C), 0);
  });

  it("measures from many apartments to one class building at once", () => {
    const graph = buildWalkGraph(ways);
    const walks = walkMetersTo(graph, [place(A), place(B), place(C)], place(C));
    expect(walks[2]).toBeCloseTo(0, 0);
    expect(walks[1]).toBeCloseTo(meters(B, C), 0);
  });
});
