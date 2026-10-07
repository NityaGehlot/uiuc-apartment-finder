import { describe, expect, it } from "vitest";
import { estimatedWalkingMinutes, MAIN_QUAD, straightLineMeters } from "../src/distance.ts";

// Coordinates of Grainger Engineering Library, about 550 m north of the Main Quad.
const GRAINGER = { latitude: 40.1125, longitude: -88.2269 };

describe("distance", () => {
  it("measures zero distance from a place to itself", () => {
    expect(straightLineMeters(MAIN_QUAD, MAIN_QUAD)).toBe(0);
  });

  it("gives a realistic distance and walk from the Quad to Grainger", () => {
    expect(straightLineMeters(MAIN_QUAD, GRAINGER)).toBeGreaterThan(500);
    expect(straightLineMeters(MAIN_QUAD, GRAINGER)).toBeLessThan(650);
    expect(estimatedWalkingMinutes(MAIN_QUAD, GRAINGER)).toBeGreaterThanOrEqual(8);
    expect(estimatedWalkingMinutes(MAIN_QUAD, GRAINGER)).toBeLessThanOrEqual(11);
  });
});
