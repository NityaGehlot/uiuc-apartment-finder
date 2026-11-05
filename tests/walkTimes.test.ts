import { beforeEach, describe, expect, it, vi } from "vitest";
import { estimatedWalkingMinutes, MAIN_QUAD } from "../src/distance.ts";
import { averageWalkMinutes, type CampusClass, walksToClasses } from "../src/myClasses.ts";
import { fetchRoute, ROUTING_URL } from "../src/walkingRoutes.ts";
import {
  forgetWalkTimes,
  formatWalk,
  loadSavedWalkTimes,
  onWalkTimesChange,
  rememberWalks,
  walkInfo,
  walkingMinutes,
} from "../src/walkTimes.ts";
import { fitOf, NO_NEEDS } from "../src/apartmentNeeds.ts";

class MemoryStorage {
  values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

const apartment = { latitude: 40.106107, longitude: -88.233016 };
const siebel = { latitude: 40.1138, longitude: -88.2249 };
const cs124: CampusClass = { id: "a", name: "CS 124", buildingName: "Siebel Center for Computer Science", ...siebel, addedAt: 1 };

beforeEach(() => forgetWalkTimes());

describe("walking times along streets", () => {
  it("uses the route's real distance at a 3 mph pace once it's known", () => {
    rememberWalks([{ from: apartment, to: siebel, meters: 1635 }]);
    expect(walkingMinutes(apartment, siebel)).toBe(20);
    expect(walkInfo(apartment, siebel)).toEqual({ minutes: 20, meters: 1635, estimate: false });
    expect(formatWalk(apartment, siebel)).toBe("20 min");
  });

  it("falls back to the straight-line estimate, marked ≈, until the route is known", () => {
    const estimate = estimatedWalkingMinutes(apartment, siebel);
    expect(walkInfo(apartment, siebel).estimate).toBe(true);
    expect(walkingMinutes(apartment, siebel)).toBe(estimate);
    expect(formatWalk(apartment, siebel)).toBe(`≈ ${estimate} min`);
  });

  it("feeds the walks to classes, so every screen that shows them uses streets", () => {
    rememberWalks([{ from: apartment, to: siebel, meters: 1635 }]);
    expect(walksToClasses(apartment, [cs124])[0].minutes).toBe(20);
    expect(averageWalkMinutes(apartment, [cs124])).toBe(20);
  });

  it("tells the app when new walking times arrive, so it can redraw", () => {
    const listener = vi.fn();
    onWalkTimesChange(listener);
    rememberWalks([{ from: apartment, to: siebel, meters: 1635 }]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("saves walks in the browser, so they aren't asked for again after a reload", () => {
    const storage = new MemoryStorage();
    rememberWalks([{ from: apartment, to: siebel, meters: 1635 }], storage);
    forgetWalkTimes();
    expect(walkInfo(apartment, siebel).estimate).toBe(true);
    loadSavedWalkTimes(storage);
    expect(walkingMinutes(apartment, siebel)).toBe(20);
  });
});

describe("the walking directions service", () => {
  const ok = (body: object) => vi.fn(async (_url: string) => new Response(JSON.stringify(body), { status: 200 }));

  it("asks for a walking route (longitude first) and returns its path and distance", async () => {
    const fetchFn = ok({ code: "Ok", routes: [{ distance: 1635, geometry: { coordinates: [[-88.233, 40.106], [-88.2249, 40.1138]] } }] });
    const route = await fetchRoute(apartment, siebel, fetchFn);
    expect(fetchFn.mock.calls[0][0]).toBe(`${ROUTING_URL}/route/v1/foot/-88.233016,40.106107;-88.2249,40.1138?overview=full&geometries=geojson`);
    expect(route).toEqual({ meters: 1635, path: [[-88.233, 40.106], [-88.2249, 40.1138]] });
  });

  it("gives up quietly when the service can't find a route or is down", async () => {
    expect(await fetchRoute(apartment, siebel, ok({ code: "NoRoute" }))).toBeNull();
    expect(await fetchRoute(apartment, siebel, vi.fn(async () => new Response("", { status: 503 })))).toBeNull();
    expect(await fetchRoute(apartment, siebel, vi.fn(async () => Promise.reject(new Error("offline"))))).toBeNull();
  });
});

describe("walks to the Main Quad along streets", () => {
  it("are what the needs box's Max walk uses", () => {
    const building = { ...apartment, id: "a", name: "A", addressOnly: false, address: "", website: null, landlord: null, floors: null, details: {} };
    const tenMinutes = { ...NO_NEEDS, maxWalkMinutes: 10 };
    rememberWalks([{ from: building, to: MAIN_QUAD, meters: 720 }]); // 9 minutes along streets
    expect(fitOf(building, tenMinutes, [])).toBe("match");
    rememberWalks([{ from: building, to: MAIN_QUAD, meters: 1200 }]); // 15 minutes
    expect(fitOf(building, tenMinutes, [])).toBe("miss");
  });
});
