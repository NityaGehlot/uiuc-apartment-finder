import { describe, expect, it, vi } from "vitest";
import { createTravelPlanner, type RouteProfile, type Trip } from "../src/classTravel.ts";
import type { LatLng } from "../src/distance.ts";

const apartment = { latitude: 40.1045, longitude: -88.2205 };
const otherApartment = { latitude: 40.106, longitude: -88.233 };
const siebel = { latitude: 40.1138, longitude: -88.2249 };
const altgeld = { latitude: 40.1092, longitude: -88.2283 };
const path: [number, number][] = [
  [-88.2205, 40.1045],
  [-88.2249, 40.1138],
];

const nameOf = (to: LatLng) => (to === siebel ? "Siebel" : to === altgeld ? "Altgeld" : "coffee");

/** A stand-in directions service that answers instantly and records what was asked. */
function fakeServices({ bus = true, tableWorks = true } = {}) {
  const asked: string[] = [];
  const route = vi.fn(async (profile: RouteProfile, _from: LatLng, to: LatLng) => {
    asked.push(`${profile} route to ${nameOf(to)}`);
    return { meters: 1600, seconds: profile === "bike" ? 330 : 250, path };
  });
  // Every class's time for one way of getting there, in one request.
  const table = vi.fn(async (profile: RouteProfile, _from: LatLng, destinations: LatLng[]) => {
    asked.push(`${profile} times to ${destinations.map(nameOf).join(", ")}`);
    return tableWorks ? destinations.map(() => ({ meters: 1600, seconds: profile === "bike" ? 330 : 250 })) : null;
  });
  const busTrip = vi.fn(async (_from: LatLng, to: LatLng): Promise<Trip | null> => {
    asked.push(`bus to ${nameOf(to)}`);
    return { minutes: 12, meters: null, path, note: "22 Illini, leaves 9:04 AM" };
  });
  const pause = vi.fn(async () => {});
  const planner = createTravelPlanner({ route, table, busTrip: bus ? busTrip : null, walkMinutes: () => 20, pause });
  return { planner, asked, route, table, busTrip, pause };
}

describe("planning trips to classes from an apartment", () => {
  it("gets every class's walking and biking times in one request each, buses once the walks are in, then driving and the map's routes", async () => {
    const { planner, asked } = fakeServices();
    await planner.plan(apartment, [siebel, altgeld]);
    expect(asked).toEqual([
      "foot times to Siebel, Altgeld",
      // The walks arrive while the second before the next request passes.
      "bike times to Siebel, Altgeld",
      "bus to Siebel",
      "bus to Altgeld",
      // The driving server takes about 9 seconds to answer for many places at once, but a fraction of a second for one route.
      "car route to Siebel",
      "car route to Altgeld",
      // The map starts on walking, so only the walking routes are drawn.
      "foot route to Siebel",
      "foot route to Altgeld",
    ]);
  });

  it("starts the next request a second later without waiting for a slow answer", async () => {
    const asked: string[] = [];
    let answerBike = () => {};
    const planner = createTravelPlanner({
      route: async (profile) => {
        asked.push(`${profile} route`);
        return { meters: 1600, seconds: 250, path };
      },
      table: async (profile, _from, destinations) => {
        asked.push(`${profile} times`);
        if (profile === "bike") {
          await new Promise<void>((resolve) => (answerBike = resolve));
        }
        return destinations.map(() => ({ meters: 1600, seconds: 250 }));
      },
      busTrip: null,
      walkMinutes: () => 20,
      pause: async () => {},
    });
    const planned = planner.plan(apartment, [siebel]);
    await vi.waitFor(() => expect(asked).toEqual(["foot times", "bike times", "car route", "foot route"]));
    expect(planner.trip("bike", apartment, siebel)).toBeUndefined();
    answerBike();
    await planned;
    expect(planner.trip("bike", apartment, siebel)?.minutes).toBe(4);
  });

  it("draws another mode's routes once the map is switched to it", async () => {
    const { planner, asked } = fakeServices({ bus: false });
    await planner.plan(apartment, [siebel]);
    asked.length = 0;
    planner.setMode("bike");
    await planner.plan(apartment, [siebel]);
    expect(asked).toEqual(["bike route to Siebel"]);
    expect(planner.trip("bike", apartment, siebel)?.path).toEqual(path);
  });

  it("waits a second between requests to the free directions service", async () => {
    const { planner, pause } = fakeServices({ bus: false });
    await planner.plan(apartment, [siebel]);
    expect(pause).toHaveBeenCalledWith(1000);
    // Walking and biking times, the driving route, and the walking route.
    expect(pause).toHaveBeenCalledTimes(4);
  });

  it("knows nothing until asked, then has each mode's time and length, and the route the map shows", async () => {
    const { planner } = fakeServices();
    expect(planner.trip("bike", apartment, siebel)).toBeUndefined();
    await planner.plan(apartment, [siebel]);
    // Walking uses the same along-the-streets minutes as the rest of the app, not the service's slower pace.
    expect(planner.trip("walk", apartment, siebel)).toEqual({ minutes: 20, meters: 1600, path });
    expect(planner.trip("bike", apartment, siebel)).toEqual({ minutes: 6, meters: 1600, path: [] });
    expect(planner.trip("drive", apartment, siebel)).toEqual({ minutes: 4, meters: 1600, path, note: "Not counting parking" });
    expect(planner.trip("bus", apartment, siebel)?.note).toBe("22 Illini, leaves 9:04 AM");
  });

  it("asks for each class's route one at a time when the times can't all be had at once", async () => {
    const { planner, asked } = fakeServices({ bus: false, tableWorks: false });
    await planner.plan(apartment, [siebel, altgeld]);
    expect(asked.filter((entry) => entry.startsWith("bike"))).toEqual(["bike times to Siebel, Altgeld", "bike route to Siebel", "bike route to Altgeld"]);
    expect(planner.trip("bike", apartment, altgeld)).toEqual({ minutes: 6, meters: 1600, path });
  });

  it("says there's no trip when a service has no route, and no bus without an MTD key", async () => {
    const { planner } = fakeServices({ bus: false });
    expect(planner.busAvailable).toBe(false);
    const noRoute = createTravelPlanner({
      route: async () => null,
      table: async (_profile, _from, destinations) => destinations.map(() => null),
      busTrip: null,
      walkMinutes: () => 20,
      pause: async () => {},
    });
    await noRoute.plan(apartment, [siebel]);
    expect(noRoute.trip("bike", apartment, siebel)).toBeNull();
    await planner.plan(apartment, [siebel]);
    expect(planner.trip("bus", apartment, siebel)).toBeNull();
  });

  it("asks only once per apartment, so reopening it is instant", async () => {
    const { planner, route, table } = fakeServices({ bus: false });
    await planner.plan(apartment, [siebel]);
    await planner.plan(apartment, [siebel]);
    expect(table).toHaveBeenCalledTimes(2);
    expect(route).toHaveBeenCalledTimes(2);
  });

  it("stops asking about an apartment once another one is opened", async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const asked: string[] = [];
    const planner = createTravelPlanner({
      route: async (profile, from) => {
        asked.push(`${profile} route from ${from === apartment ? "first" : "second"}`);
        return { meters: 1, seconds: 60, path };
      },
      table: async (profile, from, destinations) => {
        asked.push(`${profile} times from ${from === apartment ? "first" : "second"}`);
        await gate;
        return destinations.map(() => ({ meters: 1, seconds: 60 }));
      },
      busTrip: null,
      walkMinutes: () => 1,
      pause: async () => {},
    });
    const first = planner.plan(apartment, [siebel]);
    const second = planner.plan(otherApartment, [siebel]);
    release();
    await Promise.all([first, second]);
    expect(asked.filter((entry) => entry.endsWith("first"))).toEqual(["foot times from first"]);
    expect(asked.filter((entry) => entry.endsWith("second"))).toHaveLength(4);
  });

  it("tells the app as each set of times and each route arrives, until it stops listening", async () => {
    const { planner } = fakeServices({ bus: false });
    const listener = vi.fn();
    const stop = planner.onChange(listener);
    await planner.plan(apartment, [siebel]);
    expect(listener).toHaveBeenCalledTimes(4);
    stop();
    planner.setMode("bike");
    expect(listener).toHaveBeenCalledTimes(4);
  });

  it("starts on walking, and remembers which mode's route to draw", () => {
    const { planner } = fakeServices();
    expect(planner.mode()).toBe("walk");
    planner.setMode("drive");
    expect(planner.mode()).toBe("drive");
  });
});

describe("the walk to a nearby place", () => {
  const coffee = { latitude: 40.1052, longitude: -88.2214 };

  it("is asked for next, by walking only, ahead of the remaining class trips", async () => {
    const { planner, asked } = fakeServices({ bus: false });
    const classes = planner.plan(apartment, [siebel]);
    planner.planPlace(apartment, coffee);
    await classes;
    expect(asked).toEqual(["foot times to Siebel", "foot route to coffee", "bike times to Siebel", "car route to Siebel", "foot route to Siebel"]);
    expect(planner.trip("walk", apartment, coffee)).toEqual({ minutes: 20, meters: 1600, path });
    expect(planner.trip("bike", apartment, coffee)).toBeUndefined();
  });

  it("works when no class trips are being planned", async () => {
    const { planner } = fakeServices({ bus: false });
    await planner.planPlace(apartment, coffee);
    expect(planner.trip("walk", apartment, coffee)?.minutes).toBe(20);
  });
});

describe("routes end at the building's door", () => {
  it("asks for the times and route to the door the walk was measured to, and files the trip under the building", async () => {
    const southDoor = { latitude: 40.1137, longitude: -88.2243 };
    const timesAsked: LatLng[][] = [];
    const routesAsked: LatLng[] = [];
    const planner = createTravelPlanner({
      route: async (_profile, _from, to) => {
        routesAsked.push(to);
        return { meters: 1200, seconds: 900, path };
      },
      table: async (_profile, _from, destinations) => {
        timesAsked.push(destinations);
        return destinations.map(() => ({ meters: 1200, seconds: 900 }));
      },
      busTrip: null,
      walkMinutes: () => 15,
      pause: async () => {},
      entrance: (_from, to) => (to === siebel ? southDoor : null),
    });
    await planner.plan(apartment, [siebel, altgeld]);
    expect(timesAsked[0]).toEqual([southDoor, altgeld]);
    // Driving, then the walking routes the map shows.
    expect(routesAsked).toEqual([southDoor, altgeld, southDoor, altgeld]);
    expect(planner.trip("walk", apartment, siebel)?.minutes).toBe(15);
  });
});
