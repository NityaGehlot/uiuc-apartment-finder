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

/** A stand-in directions service that answers instantly and records what was asked. */
function fakeServices({ bus = true } = {}) {
  const asked: string[] = [];
  const route = vi.fn(async (profile: RouteProfile, _from: LatLng, to: LatLng) => {
    asked.push(`${profile} to ${to === siebel ? "Siebel" : "Altgeld"}`);
    return { meters: 1600, seconds: profile === "bike" ? 330 : 250, path };
  });
  const busTrip = vi.fn(async (_from: LatLng, to: LatLng): Promise<Trip | null> => {
    asked.push(`bus to ${to === siebel ? "Siebel" : "Altgeld"}`);
    return { minutes: 12, meters: null, path, note: "22 Illini, leaves 9:04 AM" };
  });
  const pause = vi.fn(async () => {});
  const planner = createTravelPlanner({ route, busTrip: bus ? busTrip : null, walkMinutes: () => 20, pause });
  return { planner, asked, route, busTrip, pause };
}

describe("planning trips to classes from an apartment", () => {
  it("gets walking routes first for every class, then biking, driving, and buses", async () => {
    const { planner, asked } = fakeServices();
    await planner.plan(apartment, [siebel, altgeld]);
    expect(asked).toEqual([
      "foot to Siebel",
      "foot to Altgeld",
      "bike to Siebel",
      "bike to Altgeld",
      "car to Siebel",
      "car to Altgeld",
      "bus to Siebel",
      "bus to Altgeld",
    ]);
  });

  it("waits a second between requests to the free directions service", async () => {
    const { planner, pause } = fakeServices({ bus: false });
    await planner.plan(apartment, [siebel]);
    expect(pause).toHaveBeenCalledWith(1000);
    expect(pause.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("knows nothing until asked, then has each mode's time, route, and length", async () => {
    const { planner } = fakeServices();
    expect(planner.trip("bike", apartment, siebel)).toBeUndefined();
    await planner.plan(apartment, [siebel]);
    // Walking uses the same along-the-streets minutes as the rest of the app, not the service's slower pace.
    expect(planner.trip("walk", apartment, siebel)).toEqual({ minutes: 20, meters: 1600, path });
    expect(planner.trip("bike", apartment, siebel)).toEqual({ minutes: 6, meters: 1600, path });
    expect(planner.trip("drive", apartment, siebel)).toEqual({ minutes: 4, meters: 1600, path, note: "Not counting parking" });
    expect(planner.trip("bus", apartment, siebel)?.note).toBe("22 Illini, leaves 9:04 AM");
  });

  it("says there's no trip when a service has no route, and no bus without an MTD key", async () => {
    const { planner } = fakeServices({ bus: false });
    expect(planner.busAvailable).toBe(false);
    const noRoute = createTravelPlanner({ route: async () => null, busTrip: null, walkMinutes: () => 20, pause: async () => {} });
    await noRoute.plan(apartment, [siebel]);
    expect(noRoute.trip("bike", apartment, siebel)).toBeNull();
    await planner.plan(apartment, [siebel]);
    expect(planner.trip("bus", apartment, siebel)).toBeNull();
  });

  it("asks only once per apartment, so reopening it is instant", async () => {
    const { planner, route } = fakeServices({ bus: false });
    await planner.plan(apartment, [siebel]);
    await planner.plan(apartment, [siebel]);
    expect(route).toHaveBeenCalledTimes(3);
  });

  it("stops asking about an apartment once another one is opened", async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const asked: string[] = [];
    const planner = createTravelPlanner({
      route: async (profile, from) => {
        asked.push(`${profile} from ${from === apartment ? "first" : "second"}`);
        await gate;
        return { meters: 1, seconds: 60, path };
      },
      busTrip: null,
      walkMinutes: () => 1,
      pause: async () => {},
    });
    const first = planner.plan(apartment, [siebel]);
    const second = planner.plan(otherApartment, [siebel]);
    release();
    await Promise.all([first, second]);
    expect(asked.filter((entry) => entry.endsWith("first"))).toEqual(["foot from first"]);
    expect(asked.filter((entry) => entry.endsWith("second"))).toHaveLength(3);
  });

  it("tells the app as each trip arrives, until it stops listening", async () => {
    const { planner } = fakeServices({ bus: false });
    const listener = vi.fn();
    const stop = planner.onChange(listener);
    await planner.plan(apartment, [siebel]);
    expect(listener).toHaveBeenCalledTimes(3);
    stop();
    planner.setMode("bike");
    expect(listener).toHaveBeenCalledTimes(3);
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
    const { planner, route } = fakeServices({ bus: false });
    const classes = planner.plan(apartment, [siebel]);
    planner.planPlace(apartment, coffee);
    await classes;
    const askedFor = route.mock.calls.map(([profile, , to]) => `${profile} to ${to === coffee ? "coffee" : "Siebel"}`);
    expect(askedFor).toEqual(["foot to Siebel", "foot to coffee", "bike to Siebel", "car to Siebel"]);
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
  it("asks for the route to the door the walk was measured to, and files the trip under the building", async () => {
    const southDoor = { latitude: 40.1137, longitude: -88.2243 };
    const destinationsAsked: LatLng[] = [];
    const planner = createTravelPlanner({
      route: async (_profile, _from, to) => {
        destinationsAsked.push(to);
        return { meters: 1200, seconds: 900, path };
      },
      busTrip: null,
      walkMinutes: () => 15,
      pause: async () => {},
      entrance: (_from, to) => (to === siebel ? southDoor : null),
    });
    await planner.plan(apartment, [siebel, altgeld]);
    expect(destinationsAsked.slice(0, 2)).toEqual([southDoor, altgeld]);
    expect(planner.trip("walk", apartment, siebel)?.minutes).toBe(15);
  });
});
