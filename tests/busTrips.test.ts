import { describe, expect, it, vi } from "vitest";
import type { BusSchedule } from "../src/busPlanner.ts";
import { createBusTrips } from "../src/busTrips.ts";

const apartment = { latitude: 40.1, longitude: -88.23 };
const classBuilding = { latitude: 40.12, longitude: -88.23 };
const schedule: BusSchedule = {
  feedStart: "2026-08-09",
  feedEnd: "2026-12-19",
  stops: [
    ["Green & Wright", 40.1009, -88.23],
    ["Illini Union", 40.1191, -88.23],
  ],
  routes: [["22 Illini", "#5a1d5a"]],
  services: [[1]],
  shapes: [
    [
      [-88.23, 40.1009],
      [-88.231, 40.11],
      [-88.23, 40.1191],
    ],
  ],
  patterns: [{ route: 0, headsign: "North", stops: [0, 1], offsets: [0, 10], shape: 0, shapeAt: [0, 2], trips: [[480, 0]] }],
};

function setUp({ load = async () => schedule as BusSchedule | null } = {}) {
  const loadSchedule = vi.fn(load);
  return { busTrip: createBusTrips({ loadSchedule }), loadSchedule };
}

describe("a bus trip to a class", () => {
  it("walks to the stop, rides, and walks to class, worked out without asking the directions service", async () => {
    const { busTrip } = setUp();
    const trip = (await busTrip(apartment, classBuilding, 36))!;
    expect(trip.minutes).toBe(14);
    expect(trip.note).toBe("22 Illini from Green & Wright");
    expect(trip.legs!.map((leg) => leg.mode)).toEqual(["walk", "bus", "walk"]);
    // The ride follows the bus's own path between the two stops.
    expect(trip.legs![1].path).toEqual(schedule.shapes[0]);
    // The walks are drawn along streets later, only if the map shows the bus; until then they're straight.
    expect(trip.legs![0]).toMatchObject({ from: apartment, to: { latitude: 40.1009, longitude: -88.23 } });
    expect(trip.legs![2]).toMatchObject({ from: { latitude: 40.1191, longitude: -88.23 }, to: classBuilding });
    expect(trip.bus!.options[0].walkTo).toBe(2);
  });

  it("still plans the bus when walking is faster, and says so", async () => {
    const { busTrip } = setUp();
    const trip = (await busTrip(apartment, classBuilding, 12))!;
    expect(trip.walkIsFaster).toBe(true);
    expect(trip.minutes).toBe(14);
    expect(trip.legs!.map((leg) => leg.mode)).toEqual(["walk", "bus", "walk"]);
  });

  it("doesn't call walking faster when it takes the same time as the bus", async () => {
    const { busTrip } = setUp();
    expect((await busTrip(apartment, classBuilding, 14))!.walkIsFaster).toBe(false);
    expect((await busTrip(apartment, classBuilding, 13))!.walkIsFaster).toBe(true);
  });

  it("gets off at the stop closest to a building with no stop within a 10-minute walk", async () => {
    const { busTrip } = setUp();
    const farBuilding = { latitude: 40.14, longitude: -88.23 };
    const trip = (await busTrip(apartment, farBuilding, 90))!;
    expect(trip.note).toBe("22 Illini from Green & Wright");
    expect(trip.bus!.options[0].alightStop).toBe("Illini Union");
    expect(trip.legs![2]).toMatchObject({ from: { latitude: 40.1191, longitude: -88.23 }, to: farBuilding });
  });

  it("has no trip only when the schedule won't load", async () => {
    expect(await setUp({ load: async () => null }).busTrip(apartment, classBuilding, 36)).toBeNull();
  });

  it("loads the schedule once", async () => {
    const { busTrip, loadSchedule } = setUp();
    await busTrip(apartment, classBuilding, 36);
    await busTrip(apartment, classBuilding, 36);
    expect(loadSchedule).toHaveBeenCalledTimes(1);
  });
});
