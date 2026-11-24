import { describe, expect, it } from "vitest";
import { type BusSchedule, busOptions, clockTime, latestBusFor, nextMeeting } from "../src/busPlanner.ts";

// An apartment on the south side and a class 2.2 km north: about a 36-minute walk.
const apartment = { latitude: 40.1, longitude: -88.23 };
const classBuilding = { latitude: 40.12, longitude: -88.23 };

/**
 * One bus line, 22 Illini, from a stop 100 m north of the apartment (A) to a stop 100 m south of the
 * class (B) in 10 minutes, leaving A at 8:00 and 8:20 on Mondays; the same line back the other way;
 * and a stop too far from the apartment to walk to (C). August 9, 2026 is a Sunday.
 */
const schedule: BusSchedule = {
  feedStart: "2026-08-09",
  feedEnd: "2026-12-19",
  stops: [
    ["Green & Wright", 40.1009, -88.23],
    ["Halfway", 40.11, -88.23],
    ["Illini Union", 40.1191, -88.23],
    ["Far away", 40.09, -88.23],
  ],
  routes: [
    ["22 Illini", "#5a1d5a"],
    ["5 Green", "#008063"],
  ],
  services: [[1, 8]],
  shapes: [
    [
      [-88.23, 40.1009],
      [-88.231, 40.105],
      [-88.23, 40.11],
      [-88.23, 40.1191],
    ],
  ],
  patterns: [
    { route: 0, headsign: "North", stops: [0, 1, 2], offsets: [0, 5, 10], shape: 0, shapeAt: [0, 2, 3], trips: [[480, 0], [500, 0]] },
    { route: 0, headsign: "South", stops: [2, 1, 0], offsets: [0, 5, 10], shape: 0, shapeAt: [3, 2, 0], trips: [[480, 0]] },
    { route: 1, headsign: "North", stops: [3, 2], offsets: [0, 4], shape: 0, shapeAt: [0, 3], trips: [[480, 0]] },
  ],
};

describe("finding a bus from an apartment to a class", () => {
  it("walks to the nearest stop, rides, and walks to class", () => {
    const [best] = busOptions(schedule, apartment, classBuilding);
    expect(best).toMatchObject({ routeName: "22 Illini", boardStop: "Green & Wright", alightStop: "Illini Union", walkTo: 2, ride: 10, walkFrom: 2, minutes: 14 });
  });

  it("leaves out buses going the other way and stops too far to walk to", () => {
    const options = busOptions(schedule, apartment, classBuilding);
    expect(options).toHaveLength(1);
    expect(options.map((option) => option.pattern.headsign)).toEqual(["North"]);
  });

  it("finds nothing when no stop is within a 10-minute walk", () => {
    expect(busOptions(schedule, { latitude: 40.2, longitude: -88.23 }, classBuilding)).toEqual([]);
  });
});

describe("when to leave for a class", () => {
  const options = busOptions(schedule, apartment, classBuilding);

  it("takes the latest bus that still gets you to class on time", () => {
    // The 8:20 bus reaches the class at 8:32, too late for 8:30; the 8:00 one gets there at 8:12.
    const departure = latestBusFor(schedule, options, "2026-08-10", 8 * 60 + 30);
    expect(departure).toMatchObject({ leaveAt: 7 * 60 + 58, departAt: 8 * 60, arriveAt: 8 * 60 + 12 });
    expect(departure!.option.routeName).toBe("22 Illini");
    expect(latestBusFor(schedule, options, "2026-08-10", 9 * 60)!.departAt).toBe(8 * 60 + 20);
  });

  it("finds no bus on a day it doesn't run, or when every bus is too late", () => {
    expect(latestBusFor(schedule, options, "2026-08-09", 9 * 60)).toBeNull();
    expect(latestBusFor(schedule, options, "2026-08-10", 8 * 60)).toBeNull();
  });

  it("doesn't suggest a bus that would leave you waiting at class over an hour early", () => {
    expect(latestBusFor(schedule, options, "2026-08-10", 11 * 60)).toBeNull();
  });
});

describe("a class's next meeting", () => {
  const monday = (hour: number) => new Date(2026, 10, 23, hour, 0);
  const cs124 = { days: "MWF", start: "09:00", startDate: "2026-08-24", endDate: "2026-12-09" };

  it("is later today when the class hasn't started yet, and the next class day otherwise", () => {
    expect(nextMeeting(cs124, monday(7))).toEqual({ date: "2026-11-23", start: 9 * 60, day: "Mon" });
    expect(nextMeeting(cs124, monday(10))).toEqual({ date: "2026-11-25", start: 9 * 60, day: "Wed" });
    expect(nextMeeting({ ...cs124, days: "TR" }, monday(10))).toEqual({ date: "2026-11-24", start: 9 * 60, day: "Tue" });
  });

  it("is none once the class has ended, or when it has no set time", () => {
    expect(nextMeeting({ ...cs124, endDate: "2026-11-20" }, monday(7))).toBeNull();
    expect(nextMeeting({ ...cs124, start: null }, monday(7))).toBeNull();
  });

  it("waits for the class's first day", () => {
    expect(nextMeeting(cs124, new Date(2026, 7, 20, 12))).toEqual({ date: "2026-08-24", start: 9 * 60, day: "Mon" });
  });
});

it("writes times the way the rest of the app does", () => {
  expect(clockTime(7 * 60 + 58)).toBe("7:58 AM");
  expect(clockTime(12 * 60 + 5)).toBe("12:05 PM");
  expect(clockTime(0)).toBe("12:00 AM");
});
