// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BusSchedule } from "../src/busPlanner.ts";
import { createBusTrips } from "../src/busTrips.ts";
import { travelLines } from "../src/classMarkers.ts";
import { createTravelPlanner, type Trip } from "../src/classTravel.ts";
import { buildClassTravel } from "../src/classTravelSection.ts";
import { type LatLng, straightLineMeters } from "../src/distance.ts";
import type { CampusClass } from "../src/myClasses.ts";

// An apartment 2.2 km south of class, with 22 Illini running between stops near both (as in busTrips.test.ts).
const apartment = { latitude: 40.1, longitude: -88.23 };
const classBuilding = { latitude: 40.12, longitude: -88.23 };
const nearApartment = { latitude: 40.1005, longitude: -88.2305 };
const schedule: BusSchedule = {
  feedStart: "2026-08-09",
  feedEnd: "2026-12-19",
  stops: [
    ["Green & Wright", 40.1009, -88.23],
    ["Illini Union", 40.1191, -88.23],
  ],
  routes: [["22 Illini", "#5a1d5a"]],
  // Mondays, November 23 and 30 (days 106 and 113 after August 9).
  services: [[106, 113]],
  shapes: [
    [
      [-88.23, 40.1009],
      [-88.23, 40.1191],
    ],
  ],
  patterns: [{ route: 0, headsign: "North", stops: [0, 1], offsets: [0, 10], shape: 0, shapeAt: [0, 1], trips: [[480, 0], [500, 0]] }],
};
const mondayMorning = () => new Date(2026, 10, 23, 7, 0);

function classAt(place: LatLng, name: string, days = "M", start: string | null = "08:30"): CampusClass {
  return {
    id: name,
    name,
    buildingName: "Illini Union",
    ...place,
    addedAt: 1,
    schedule: { title: "", section: "AL1", crn: "1", type: "Lecture", days, start, end: "09:20", room: null, semester: "2026-fall" },
  };
}

/** The real planner and bus trips, with walks along streets (and their lengths, all at once) a third longer than a straight line, and walking all the way 36 minutes to class (60 to the far class, 2 to the close one). */
function setUp() {
  const route = vi.fn(async (_profile: string, from: LatLng, to: LatLng) => ({
    meters: Math.round(straightLineMeters(from, to) * 1.3),
    seconds: 0,
    path: [
      [from.longitude, from.latitude],
      [to.longitude, to.latitude],
    ] as [number, number][],
  }));
  const table = vi.fn(async (_profile: string, from: LatLng, destinations: LatLng[]) =>
    destinations.map((to) => ({ meters: Math.round(straightLineMeters(from, to) * 1.3), seconds: 0 })),
  );
  const busTrip = createBusTrips({ loadSchedule: async () => schedule });
  return createTravelPlanner({ route, table, busTrip, walkMinutes: (_from, to) => (to.latitude > classBuilding.latitude ? 60 : to.latitude === classBuilding.latitude ? 36 : 2), pause: async () => {} });
}

const busChip = (section: HTMLElement) => section.querySelector('.class-travel__time[data-mode="bus"]')!;
const busLine = (section: HTMLElement) => section.querySelector(".class-travel__bus")?.textContent;

afterEach(() => document.body.replaceChildren());

describe("bus times in Getting to your classes", () => {
  it("shows the bus time for a far apartment, and on Bus, which bus and when to leave", async () => {
    const planner = setUp();
    const section = buildClassTravel(apartment, [classAt(classBuilding, "CS 124")], planner, mondayMorning);
    document.body.append(section);
    await vi.waitFor(() => expect(busChip(section).textContent).toBe("2214 min"));
    expect(section.querySelector<HTMLButtonElement>('.class-travel__mode[data-mode="bus"]')!.disabled).toBe(false);
    // Bus details show once Bus is chosen, like the map's route.
    expect(busLine(section)).toBeUndefined();
    section.querySelector<HTMLButtonElement>('.class-travel__mode[data-mode="bus"]')!.click();
    // The 8:20 bus would make it 2 minutes late, so the 8:00 one: leave at 7:58.
    expect(busLine(section)).toBe("22 Illini from Green & Wright to Illini Union · Leave by 7:58 AM for Mon's 8:30 AM class");
  });

  it("shows the bus's own MTD route badge, and on Bus, the trip as a strip: walk, ride, walk", async () => {
    const planner = setUp();
    const section = buildClassTravel(apartment, [classAt(classBuilding, "CS 124")], planner, mondayMorning);
    document.body.append(section);
    await vi.waitFor(() => expect(busChip(section).textContent).toBe("2214 min"));
    const badge = busChip(section).querySelector<HTMLElement>(".route-badge")!;
    expect(badge.textContent).toBe("22");
    expect(badge.style.backgroundColor).toBe("#5a1d5a");
    expect(badge.getAttribute("aria-label")).toBe("22 Illini");
    section.querySelector<HTMLButtonElement>('.class-travel__mode[data-mode="bus"]')!.click();
    const segments = [...section.querySelectorAll<HTMLElement>(".commute-strip__part")].map((part) => `${part.dataset.mode} ${part.textContent}`);
    expect(segments).toEqual(["walk 2", "bus 2210", "walk 2"]);
    // Each part is as wide as it is long.
    expect(section.querySelector<HTMLElement>('.commute-strip__part[data-mode="bus"]')!.style.flexGrow).toBe("10");
  });

  it("still shows a bus for a class close by, saying walking is faster", async () => {
    const planner = setUp();
    const closeClass = classAt(nearApartment, "CS 128");
    const section = buildClassTravel(apartment, [closeClass], planner, mondayMorning);
    document.body.append(section);
    section.querySelector<HTMLButtonElement>('.class-travel__mode[data-mode="bus"]')!.click();
    // The only bus goes north, so it's a ride to Illini Union and a 34-minute walk back.
    await vi.waitFor(() => expect(busChip(section).textContent).toBe("2246 min"));
    expect(busLine(section)).toBe(
      "22 Illini from Green & Wright to Illini Union, then a 34-min walk · No bus gets there in time for Mon's 8:30 AM class · Walking is faster (2 min)",
    );
  });

  it("gets off at the stop closest to a building with no stop within a 10-minute walk", async () => {
    const planner = setUp();
    const farClass = classAt({ latitude: 40.14, longitude: -88.23 }, "CS 225", "M", "09:30");
    const section = buildClassTravel(apartment, [farClass], planner, mondayMorning);
    document.body.append(section);
    section.querySelector<HTMLButtonElement>('.class-travel__mode[data-mode="bus"]')!.click();
    // The 8:20 bus reaches Illini Union at 8:30, then 38 minutes on foot: 9:08.
    await vi.waitFor(() => expect(busLine(section)).toBe("22 Illini from Green & Wright to Illini Union, then a 38-min walk · Leave by 8:18 AM for Mon's 9:30 AM class"));
    expect(busChip(section).textContent).toBe("2250 min");
  });

  it("shows which bus without a leave-by time for a class with no set days and time", async () => {
    const planner = setUp();
    const section = buildClassTravel(apartment, [classAt(classBuilding, "CS 124", "", null)], planner, mondayMorning);
    document.body.append(section);
    section.querySelector<HTMLButtonElement>('.class-travel__mode[data-mode="bus"]')!.click();
    await vi.waitFor(() => expect(busLine(section)).toBe("22 Illini from Green & Wright to Illini Union"));
  });

  it("says when no bus gets there in time", async () => {
    const planner = setUp();
    const section = buildClassTravel(apartment, [classAt(classBuilding, "CS 124", "M", "08:05")], planner, mondayMorning);
    document.body.append(section);
    section.querySelector<HTMLButtonElement>('.class-travel__mode[data-mode="bus"]')!.click();
    await vi.waitFor(() => expect(busLine(section)).toBe("22 Illini from Green & Wright to Illini Union · No bus gets there in time for Mon's 8:05 AM class"));
  });

  it("says when bus times can't be loaded", async () => {
    const busTrip = createBusTrips({ loadSchedule: async () => null });
    const planner = createTravelPlanner({ route: async () => null, busTrip, walkMinutes: () => 36, pause: async () => {} });
    const section = buildClassTravel(apartment, [classAt(classBuilding, "CS 124")], planner, mondayMorning);
    document.body.append(section);
    section.querySelector<HTMLButtonElement>('.class-travel__mode[data-mode="bus"]')!.click();
    await vi.waitFor(() => expect(busLine(section)).toBe("Bus times aren't available right now."));
  });
});

describe("the bus route on the map", () => {
  it("draws the walk to the stop, the ride, and the walk to class, labeled with the time and bus", async () => {
    const planner = setUp();
    const cs124 = classAt(classBuilding, "CS 124");
    planner.setMode("bus");
    await planner.plan(apartment, [cs124]);
    const data = travelLines(apartment, [cs124], planner, "bus");
    const lines = data.features.filter((feature) => feature.geometry.type === "LineString");
    expect(lines.map((line) => (line.properties as { mode: string }).mode)).toEqual(["walk", "bus", "walk"]);
    expect(lines[1].geometry.coordinates).toEqual(schedule.shapes[0]);
    // With the map on Bus, the walks to and from the stops are drawn along streets (the stand-in's 2-point routes, here).
    expect(lines[0].geometry.coordinates).toEqual([
      [apartment.longitude, apartment.latitude],
      [-88.23, 40.1009],
    ]);
    const labels = data.features.filter((feature) => feature.geometry.type === "Point").map((feature) => (feature.properties as { label: string }).label);
    expect(labels).toEqual(["14 min · 22 Illini"]);
  });

  it("still draws the bus when walking is faster", async () => {
    const planner = setUp();
    const closeClass = classAt(nearApartment, "CS 128");
    await planner.plan(apartment, [closeClass]);
    const lines = travelLines(apartment, [closeClass], planner, "bus").features.filter((feature) => feature.geometry.type === "LineString");
    expect(lines.map((line) => (line.properties as { mode: string }).mode)).toEqual(["walk", "bus", "walk"]);
  });
});

it("passes the walking time to the bus planner, so it can tell when walking is faster", async () => {
  const busTrip = vi.fn(async (): Promise<Trip | null> => null);
  const planner = createTravelPlanner({
    route: async () => ({ meters: 1600, seconds: 1200, path: [] }),
    table: async (_profile, _from, destinations) => destinations.map(() => ({ meters: 1600, seconds: 1200 })),
    busTrip,
    walkMinutes: () => 20,
    pause: async () => {},
  });
  await planner.plan(apartment, [classBuilding]);
  expect(busTrip).toHaveBeenCalledWith(apartment, classBuilding, 20);
});
