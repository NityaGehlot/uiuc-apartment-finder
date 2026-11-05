// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { buildClassMarker, buildRouteLabel, classSpots, placeRoute, travelLines } from "../src/classMarkers.ts";
import type { TravelMode } from "../src/classTravel.ts";
import { MAIN_QUAD } from "../src/distance.ts";
import type { CampusClass } from "../src/myClasses.ts";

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

describe("travelLines", () => {
  const path: [number, number][] = [
    [MAIN_QUAD.longitude, MAIN_QUAD.latitude],
    [MAIN_QUAD.longitude, siebel.latitude],
    [siebel.longitude, siebel.latitude],
  ];
  /** A stand-in planner that only knows a bike trip to Siebel. */
  const planner = {
    trip: (mode: TravelMode, _from: unknown, to: { latitude: number }) =>
      mode === "bike" && to.latitude === siebel.latitude ? { minutes: 6, meters: 1609, path } : undefined,
  };
  const labelsOf = (data: ReturnType<typeof travelLines>) =>
    data.features.filter((feature) => feature.geometry.type === "Point").map((feature) => (feature.properties as { label: string }).label);

  it("draws the chosen mode's route along the streets, labeled with minutes and miles", () => {
    const data = travelLines(MAIN_QUAD, [cs124, math], planner, "bike");
    const lines = data.features.filter((feature) => feature.geometry.type === "LineString");
    expect(lines).toHaveLength(1);
    expect(lines[0].geometry.coordinates).toEqual(path);
    expect(lines[0].properties).toEqual({ mode: "bike" });
    expect(labelsOf(data)).toEqual(["6 min · 1.0 mi"]);
  });

  it("draws nothing for a class until that mode's route has arrived, never a straight line", () => {
    expect(travelLines(MAIN_QUAD, [cs124, math], planner, "walk").features).toEqual([]);
  });

  it("puts each label halfway along its line", () => {
    const straight: [number, number][] = [
      [MAIN_QUAD.longitude, MAIN_QUAD.latitude],
      [math.longitude, math.latitude],
    ];
    const { features } = travelLines(MAIN_QUAD, [math], { trip: () => ({ minutes: 9, meters: 700, path: straight }) }, "walk");
    const label = features.find((feature) => feature.geometry.type === "Point")!;
    expect(label.geometry.coordinates).toEqual([(MAIN_QUAD.longitude + math.longitude) / 2, (MAIN_QUAD.latitude + math.latitude) / 2]);
  });

  it("draws nothing without classes", () => {
    expect(travelLines(MAIN_QUAD, [], planner, "bike").features).toEqual([]);
  });
});

describe("the route to a nearby place", () => {
  const coffee = { latitude: 40.1052, longitude: -88.2214 };
  const path: [number, number][] = [
    [MAIN_QUAD.longitude, MAIN_QUAD.latitude],
    [coffee.longitude, coffee.latitude],
  ];

  it("is the walking route, with its time and distance", () => {
    const planner = { trip: () => ({ minutes: 5, meters: 402, path }) };
    const route = placeRoute(MAIN_QUAD, coffee, planner);
    expect(route).toEqual({ path, label: "5 min · 0.2 mi", at: [(path[0][0] + path[1][0]) / 2, (path[0][1] + path[1][1]) / 2] });
  });

  it("is nothing until the route has arrived", () => {
    expect(placeRoute(MAIN_QUAD, coffee, { trip: () => undefined })).toBeNull();
  });
});

describe("route labels", () => {
  it("are tags that sit above every pin, pink for classes and orange for nearby places", () => {
    const classLabel = buildRouteLabel("16 min · 0.8 mi", "class");
    expect(classLabel.className).toBe("route-label route-label--class");
    expect(classLabel.textContent).toBe("16 min · 0.8 mi");
    expect(buildRouteLabel("5 min · 0.2 mi", "place").className).toBe("route-label route-label--place");
  });
});
