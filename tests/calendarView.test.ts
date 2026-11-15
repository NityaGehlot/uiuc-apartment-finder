import { describe, expect, it } from "vitest";
import { classesToEvents, courseColor, courseKey, monthWeeks, sundayOf, unscheduledClasses, weekTitle } from "../src/calendarView.ts";
import { eventsInWeek } from "../src/icsCalendar.ts";
import type { CampusClass } from "../src/myClasses.ts";

const math: CampusClass = {
  id: "m",
  name: "MATH 231",
  buildingName: "Armory",
  latitude: 40.104,
  longitude: -88.236,
  addedAt: 1,
  schedule: { title: "Calculus II", section: "EDE", crn: "1", type: "Discussion/Recitation", days: "TR", start: "10:00", end: "10:50", room: "144", semester: "Fall 2026" },
};

describe("weeks, like Google Calendar", () => {
  it("start on Sunday", () => {
    expect(sundayOf("2026-09-30")).toBe("2026-09-27");
    expect(sundayOf("2026-09-27")).toBe("2026-09-27");
    expect(sundayOf("2026-10-03")).toBe("2026-09-27");
  });

  it("are titled by their month, or both months when they cross one", () => {
    expect(weekTitle("2026-11-15")).toBe("November 2026");
    expect(weekTitle("2026-09-27")).toBe("Sep – Oct 2026");
    expect(weekTitle("2026-12-27")).toBe("Dec 2026 – Jan 2027");
  });
});

describe("monthWeeks", () => {
  it("lists the weeks a month view shows, starting the Sunday on or before the 1st", () => {
    const november = monthWeeks("2026-11");
    expect(november[0][0]).toBe("2026-11-01");
    expect(november.at(-1)!.at(-1)).toBe("2026-12-05");
    const september = monthWeeks("2026-09");
    expect(september[0][0]).toBe("2026-08-30");
    expect(september.every((week) => week.length === 7)).toBe(true);
  });
});

describe("course colors", () => {
  it("groups events by course, so a course's exams share its color", () => {
    expect(courseKey("MATH 231 Midterm 5")).toBe("MATH 231");
    expect(courseKey("math231")).toBe("MATH 231");
    expect(courseKey("FiPet Meeting")).toBe("FiPet Meeting");
    expect(courseColor("MATH 231 Midterm 5")).toBe(courseColor("MATH 231"));
  });

  it("gives different courses different colors", () => {
    const colors = ["MATH 231", "STAT 107", "CS 124", "CLCV 224", "CS 199"].map(courseColor);
    expect(new Set(colors).size).toBe(5);
  });
});

describe("classes as calendar events", () => {
  it("repeat each week on their days, between their dates when known", () => {
    const dated: CampusClass = { ...math, schedule: { ...math.schedule!, startDate: "2026-08-24", endDate: "2026-12-09" } };
    const events = classesToEvents([dated]);
    expect(eventsInWeek(events, "2026-09-27").timed.map((event) => `${event.date} ${event.start} ${event.title}`)).toEqual([
      "2026-09-29 10:00 MATH 231",
      "2026-10-01 10:00 MATH 231",
    ]);
    expect(eventsInWeek(events, "2026-12-13").timed).toEqual([]);
    expect(eventsInWeek(events, "2026-08-16").timed).toEqual([]);
  });

  it("repeat every week when their dates aren't known", () => {
    expect(eventsInWeek(classesToEvents([math]), "2027-03-07").timed).toHaveLength(2);
  });

  it("show their building and room as the place, and list classes with no set time separately", () => {
    expect(classesToEvents([math])[0].location).toBe("Armory, Room 144");
    const handAdded: CampusClass = { id: "h", name: "CS 124", buildingName: "Siebel Center for Computer Science", latitude: 40.11, longitude: -88.22, addedAt: 2 };
    expect(classesToEvents([handAdded])).toEqual([]);
    expect(unscheduledClasses([math, handAdded])).toEqual(["CS 124 · Siebel Center for Computer Science"]);
  });
});
