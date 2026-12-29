import { describe, expect, it } from "vitest";
import { type BusSchedule, scheduleDayFor } from "../src/busPlanner.ts";
import { describeBus } from "../src/classTravelSection.ts";
import type { CampusClass } from "../src/myClasses.ts";

const DAY = 24 * 60 * 60 * 1000;
const dayOf = (date: string) => (Date.parse(date) - Date.parse("2026-08-09")) / DAY;

/** Mondays: the 8:00 bus on four normal weeks, and only a 7:00 bus in Thanksgiving week and on the last Monday. */
const schedule: BusSchedule = {
  feedStart: "2026-08-09",
  feedEnd: "2026-12-19",
  stops: [["Green & Wright", 40.1009, -88.23], ["Illini Union", 40.1191, -88.23]],
  routes: [["22 Illini", "#5a1d5a"]],
  services: [["2026-10-05", "2026-10-12", "2026-11-16", "2026-11-30"].map(dayOf), ["2026-11-23", "2026-12-14"].map(dayOf)],
  shapes: [[[-88.23, 40.1009], [-88.23, 40.1191]]],
  patterns: [{ route: 0, headsign: "North", stops: [0, 1], offsets: [0, 10], shape: 0, shapeAt: [0, 1], trips: [[420, 1], [470, 0], [480, 0]] }],
};
const option = {
  pattern: schedule.patterns[0], board: 0, alight: 1, routeName: "22 Illini", boardStop: "Green & Wright", alightStop: "Illini Union",
  walkTo: 2, ride: 10, walkFrom: 2, minutes: 14,
};
const classOn = (days: string, start: string, startDate: string, endDate: string) =>
  ({ id: "a", name: "CS 128", buildingName: "Siebel", latitude: 40.12, longitude: -88.23, addedAt: 1, schedule: { days, start, end: "09:20", startDate, endDate } }) as unknown as CampusClass;
const describeOn = (campusClass: CampusClass, now: string, bus = schedule) =>
  describeBus({ minutes: 14, meters: 0, path: [], bus: { schedule: bus, options: [option] } } as never, campusClass, new Date(now));

describe("which day of the saved schedule a class date uses", () => {
  it("is the date itself while the schedule covers it, even in a break week", () => {
    expect(scheduleDayFor(schedule, "2026-10-05")).toEqual({ date: "2026-10-05", estimatedFrom: null });
    expect(scheduleDayFor(schedule, "2026-11-23")).toEqual({ date: "2026-11-23", estimatedFrom: null });
    expect(scheduleDayFor(schedule, "2026-12-19")!.estimatedFrom).toBeNull();
  });

  it("is a normal week's same weekday once the schedule has ended, not a break week's", () => {
    expect(scheduleDayFor(schedule, "2027-01-25")).toEqual({ date: "2026-11-30", estimatedFrom: "fall" });
  });

  it("estimates the days before a schedule starts too", () => {
    expect(scheduleDayFor(schedule, "2026-08-03")).toEqual({ date: "2026-11-30", estimatedFrom: "fall" });
  });

  it("names the semester the estimate comes from", () => {
    const spring = { ...schedule, feedStart: "2027-01-17", feedEnd: "2027-05-15", services: [[1, 8, 15], []] };
    expect(scheduleDayFor(spring, "2027-08-23")).toEqual({ date: "2027-02-01", estimatedFrom: "spring" });
  });

  it("has nothing to estimate from on a weekday when no buses run", () => {
    expect(scheduleDayFor(schedule, "2027-01-24")).toBeNull();
  });
});

describe("leave-by times for a semester MTD hasn't posted", () => {
  const spring = classOn("M", "08:30", "2027-01-19", "2027-05-05");

  it("estimates from fall and says so", () => {
    expect(describeOn(spring, "2026-12-29T12:00")).toBe(
      "22 Illini from Green & Wright to Illini Union · Leave by about 7:58 AM for Mon's 8:30 AM class (based on fall's schedule)",
    );
  });

  it("doesn't call a posted date an estimate", () => {
    const fall = classOn("M", "08:30", "2026-08-24", "2026-12-09");
    expect(describeOn(fall, "2026-10-04T12:00")).toBe("22 Illini from Green & Wright to Illini Union · Leave by 7:58 AM for Mon's 8:30 AM class");
  });

  it("labels the estimate when no bus gets there in time", () => {
    expect(describeOn(classOn("M", "06:30", "2027-01-19", "2027-05-05"), "2026-12-29T12:00")).toContain(
      "No bus gets there in time for Mon's 6:30 AM class (based on fall's schedule)",
    );
  });

  it("says the schedule isn't posted when there's nothing to estimate from", () => {
    expect(describeOn(classOn("U", "08:30", "2027-01-19", "2027-05-05"), "2026-12-29T12:00")).toContain("MTD hasn't posted the schedule for Sun's 8:30 AM class yet");
  });
});
