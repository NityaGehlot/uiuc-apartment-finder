// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { buildClassMarker, classSpots, walkLines } from "../src/classMarkers.ts";
import { MAIN_QUAD } from "../src/distance.ts";
import type { CampusClass } from "../src/myClasses.ts";
import { forgetWalkTimes, rememberWalks } from "../src/walkTimes.ts";

const siebel = { buildingName: "Siebel Center for Computer Science", latitude: 40.1138, longitude: -88.2249 };
const cs124: CampusClass = { id: "a", name: "CS 124", ...siebel, addedAt: 1 };
const cs128: CampusClass = { id: "b", name: "CS 128", ...siebel, addedAt: 2 };
const math: CampusClass = { id: "c", name: "MATH 241", buildingName: "Altgeld Hall", latitude: 40.1092, longitude: -88.2283, addedAt: 3 };

describe("classSpots", () => {
  it("puts classes in the same building on one marker, in the order they were added", () => {
    const spots = classSpots([math, cs128, cs124]);
    expect(spots).toHaveLength(2);
    expect(spots.find((spot) => spot.buildingName === siebel.buildingName)!.classes.map((campusClass) => campusClass.name)).toEqual(["CS 124", "CS 128"]);
  });
});

describe("buildClassMarker", () => {
  it("is a labeled tag with the class names, and says the building on hover", () => {
    const [spot] = classSpots([cs124, cs128]);
    const marker = buildClassMarker(spot);
    expect(marker.className).toContain("class-marker");
    expect(marker.textContent).toBe("CS 124 · CS 128");
    expect(marker.title).toBe("CS 124, CS 128 · Siebel Center for Computer Science");
    expect(marker.getAttribute("aria-label")).toBe(marker.title);
  });
});

describe("walkLines", () => {
  beforeEach(() => forgetWalkTimes());
  const labelsOf = (data: ReturnType<typeof walkLines>) =>
    data.features.filter((feature) => feature.geometry.type === "Point").map((feature) => (feature.properties as { label: string }).label);

  it("draws nothing for a class building until its route along the streets has arrived", () => {
    expect(walkLines(MAIN_QUAD, [cs124, cs128, math], new Map()).features).toEqual([]);
  });

  it("draws only the buildings whose routes have arrived", () => {
    const path: [number, number][] = [
      [MAIN_QUAD.longitude, MAIN_QUAD.latitude],
      [math.longitude, math.latitude],
    ];
    const data = walkLines(MAIN_QUAD, [cs124, math], new Map([[math.buildingName, path]]));
    const lines = data.features.filter((feature) => feature.geometry.type === "LineString");
    expect(lines).toHaveLength(1);
    expect(lines[0].geometry.coordinates).toEqual(path);
  });

  it("follows the streets once the route is known, labeled with minutes and miles like Google Maps", () => {
    const path: [number, number][] = [
      [MAIN_QUAD.longitude, MAIN_QUAD.latitude],
      [MAIN_QUAD.longitude, siebel.latitude],
      [siebel.longitude, siebel.latitude],
    ];
    rememberWalks([{ from: MAIN_QUAD, to: siebel, meters: 1609 }]);
    const data = walkLines(MAIN_QUAD, [cs124], new Map([[siebel.buildingName, path]]));
    expect(data.features[0].geometry.coordinates).toEqual(path);
    expect(labelsOf(data)).toEqual(["20 min · 1.0 mi"]);
  });

  it("puts each label halfway along its line", () => {
    const path: [number, number][] = [
      [MAIN_QUAD.longitude, MAIN_QUAD.latitude],
      [math.longitude, math.latitude],
    ];
    const { features } = walkLines(MAIN_QUAD, [math], new Map([[math.buildingName, path]]));
    const label = features.find((feature) => feature.geometry.type === "Point")!;
    expect(label.geometry.coordinates).toEqual([(MAIN_QUAD.longitude + math.longitude) / 2, (MAIN_QUAD.latitude + math.latitude) / 2]);
  });

  it("draws nothing without classes", () => {
    expect(walkLines(MAIN_QUAD, [], new Map()).features).toEqual([]);
  });
});
