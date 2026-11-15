// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CampusClass } from "../src/myClasses.ts";
import { setUpWeekCalendar, weekLayout } from "../src/weekCalendar.ts";

function picked(id: string, name: string, days: string, start: string | null, end: string | null, type = "Lecture", room: string | null = "144", buildingName = "Armory"): CampusClass {
  return {
    id,
    name,
    buildingName,
    latitude: 40.104,
    longitude: -88.236,
    addedAt: 1,
    schedule: { title: "Course", section: "A", crn: id, type, days, start, end, room, semester: "Fall 2026" },
  };
}

const math = picked("m", "MATH 231", "TR", "10:00", "10:50", "Discussion/Recitation");
const clcv = picked("c", "CLCV 224", "TR", "15:30", "16:20", "Lecture", "THEAT", "Lincoln Hall");
const handAdded: CampusClass = { id: "h", name: "CS 124", buildingName: "Siebel Center for Computer Science", latitude: 40.11, longitude: -88.22, addedAt: 2 };

describe("weekLayout", () => {
  it("puts each class on each of its days, at its times", () => {
    const { blocks } = weekLayout([math]);
    expect(blocks.map((block) => [block.day, block.start, block.end, block.title, block.detail])).toEqual([
      ["T", 600, 650, "MATH 231", "Discussion/Recitation · Armory, Room 144"],
      ["R", 600, 650, "MATH 231", "Discussion/Recitation · Armory, Room 144"],
    ]);
  });

  it("always shows Monday to Friday, and the weekend only when a class meets then", () => {
    expect(weekLayout([math]).days.map((day) => day.label)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri"]);
    expect(weekLayout([math, picked("s", "ART 101", "S", "09:00", "11:50")]).days.map((day) => day.label)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
  });

  it("runs from the hour of the earliest class to the hour after the latest one ends", () => {
    expect(weekLayout([math, clcv])).toMatchObject({ firstHour: 10, lastHour: 17 });
  });

  it("puts classes that overlap side by side", () => {
    const lab = picked("l", "CS 124", "T", "10:30", "11:20", "Laboratory");
    const tuesday = weekLayout([math, lab]).blocks.filter((block) => block.day === "T");
    expect(tuesday.map((block) => [block.title, block.lane, block.lanes])).toEqual([
      ["MATH 231", 0, 2],
      ["CS 124", 1, 2],
    ]);
  });

  it("lists classes without set days or times below the calendar instead", () => {
    const online = picked("o", "STAT 107", "", null, null, "Online", null);
    expect(weekLayout([math, online, handAdded]).unscheduled).toEqual(["STAT 107 · Online", "CS 124 · Siebel Center for Computer Science"]);
  });
});

describe("the calendar on My Classes", () => {
  let root: HTMLElement;
  let onPick: ReturnType<typeof vi.fn<(classId: string) => void>>;

  beforeEach(() => {
    document.body.innerHTML = `<div id="calendar"></div>`;
    root = document.querySelector("#calendar")!;
    onPick = vi.fn<(classId: string) => void>();
  });

  it("shows the week with a block for each class meeting, and finds a class on the map when its block is clicked", () => {
    setUpWeekCalendar(root, onPick).show([math, clcv]);
    expect([...root.querySelectorAll(".week__day-name")].map((day) => day.textContent)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri"]);
    const blocks = [...root.querySelectorAll<HTMLButtonElement>(".week__block")];
    expect(blocks).toHaveLength(4);
    expect(blocks[0].textContent).toContain("MATH 231");
    expect(blocks[0].textContent).toContain("10:00–10:50 AM");
    blocks[0].click();
    expect(onPick).toHaveBeenCalledWith("m");
  });

  it("says how to fill it in when there are no classes yet", () => {
    setUpWeekCalendar(root, onPick).show([]);
    expect(root.querySelector(".week__empty")!.textContent).toBe("Your week will show here once you add classes.");
    expect(root.querySelectorAll(".week__block")).toHaveLength(0);
  });

  it("lists classes without set times under the calendar", () => {
    setUpWeekCalendar(root, onPick).show([math, handAdded]);
    expect(root.querySelector(".week__unscheduled")!.textContent).toBe("No set time: CS 124 · Siebel Center for Computer Science");
  });
});
