import { describe, expect, it } from "vitest";
import type { BusSchedule } from "../src/busPlanner.ts";
import { decideBusUpdate } from "../scripts/busScheduleUpdate.ts";

/** A schedule with `trips` buses a day; only its dates and size matter here. */
const feed = (feedStart: string, feedEnd: string, trips = 1000): BusSchedule => ({
  feedStart, feedEnd, stops: Array.from({ length: 100 }, (_each, index) => [`Stop ${index}`, 40.1, -88.2]), routes: [["22 Illini", "#5a1d5a"]], services: [[0]], shapes: [[]],
  patterns: [{ route: 0, headsign: "", stops: [0, 1], offsets: [0, 5], shape: 0, shapeAt: [0, 0], trips: Array.from({ length: trips }, (_each, index): [number, number] => [index, 0]) }],
});
const fall = feed("2026-08-09", "2026-12-19");
const spring = feed("2027-01-17", "2027-05-15");
const action = (current: BusSchedule, next: BusSchedule, today: string) => decideBusUpdate(current, next, today).action;

describe("the daily check of MTD's bus schedule", () => {
  it("does nothing while MTD still has the same schedule", () => {
    expect(action(fall, structuredClone(fall), "2026-12-29")).toBe("keep");
  });

  it("switches to spring as soon as it's posted, once fall has ended", () => {
    expect(action(fall, spring, "2026-12-29")).toBe("publish");
  });

  it("keeps fall's real times until its last day when spring is posted early", () => {
    expect(action(fall, spring, "2026-12-10")).toBe("keep");
    expect(action(fall, spring, "2026-12-19")).toBe("keep");
    expect(action(fall, spring, "2026-12-20")).toBe("publish");
  });

  it("takes MTD's corrections during a semester", () => {
    expect(action(fall, feed("2026-08-09", "2026-12-19", 1010), "2026-10-01")).toBe("publish");
  });

  it("works the same way every year", () => {
    for (let year = 2027; year < 2060; year += 1) {
      const thisSpring = feed(`${year}-01-17`, `${year}-05-15`);
      const thisFall = feed(`${year}-08-08`, `${year}-12-18`);
      const nextSpring = feed(`${year + 1}-01-16`, `${year + 1}-05-14`);
      expect(action(thisSpring, thisFall, `${year}-08-01`)).toBe("publish");
      expect(action(thisFall, nextSpring, `${year + 1}-01-05`)).toBe("publish");
    }
  });

  it("skips summer and winter-break schedules, whose fewer buses would spoil the estimates", () => {
    expect(action(spring, feed("2027-05-16", "2027-08-07"), "2027-05-20")).toBe("keep");
    expect(action(fall, feed("2026-12-20", "2027-01-16"), "2026-12-29")).toBe("keep");
  });

  it("takes a schedule that covers a break and the semester after it", () => {
    expect(action(fall, feed("2026-12-20", "2027-05-15"), "2026-12-29")).toBe("publish");
  });

  it("never goes back to an older schedule", () => {
    expect(action(spring, fall, "2027-05-20")).toBe("keep");
  });

  it("refuses a broken or half-empty schedule, so good times aren't replaced by bad ones", () => {
    expect(action(fall, feed("2027-01-17", "2027-05-15", 0), "2026-12-29")).toBe("reject");
    expect(action(fall, feed("2027-01-17", "2027-05-15", 400), "2026-12-29")).toBe("reject");
    expect(action(fall, { ...spring, stops: [] }, "2026-12-29")).toBe("reject");
    expect(action(fall, { ...spring, feedStart: undefined as never, feedEnd: undefined as never }, "2026-12-29")).toBe("reject");
  });
});
