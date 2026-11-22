// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { catalogDays, courseInTitle, findCalendarClasses, matchCalendarClass, semesterFor } from "../src/calendarClasses.ts";
import { setUpCalendarClasses } from "../src/calendarClassesPanel.ts";
import type { CatalogCourse, CourseBuildings, CourseCatalog } from "../src/courseCatalog.ts";
import type { CalendarEvent } from "../src/icsCalendar.ts";
import type { CampusClass } from "../src/myClasses.ts";

/** A weekly class in someone's Google Calendar. */
function weekly(title: string, days: string[], start: string, end: string, location = ""): CalendarEvent {
  return {
    uid: `${title}-${days.join("")}-${start}`,
    title,
    location,
    start: `2026-08-25T${start}`,
    end: `2026-08-25T${end}`,
    allDay: false,
    repeat: { freq: "WEEKLY", interval: 1, days, until: "2026-12-09T23:59" },
  } as CalendarEvent;
}

const clcv224: CatalogCourse = {
  title: "Greco-Roman Antiquity",
  sections: [
    { crn: "71430", section: "AL1", meetings: [{ type: "Lecture", days: "TR", start: "15:30", end: "16:45", building: "Lincoln Hall", room: "1092" }] },
    { crn: "71436", section: "AD1", meetings: [{ type: "Discussion/Recitation", days: "F", start: "10:00", end: "10:50", building: "Education Building", room: "37" }] },
    { crn: "71440", section: "AD2", meetings: [{ type: "Discussion/Recitation", days: "F", start: "10:00", end: "10:50", building: "David Kinley Hall", room: "113" }] },
  ],
};
const buildings: CourseBuildings = {
  "Lincoln Hall": { name: "Lincoln Hall", latitude: 40.1066, longitude: -88.2284 },
  "Education Building": { name: "Education Building", latitude: 40.1055, longitude: -88.2297 },
  "David Kinley Hall": { name: "David Kinley Hall", latitude: 40.1047, longitude: -88.2287 },
};
const lecture = weekly("CLCV 224 Lecture", ["TU", "TH"], "15:30", "16:45");

describe("reading classes out of a calendar", () => {
  it("finds a course name in an event's title, however it's written", () => {
    expect(courseInTitle("CLCV 224 Lecture")).toEqual({ subject: "CLCV", number: "224" });
    expect(courseInTitle("cs124 lab")).toEqual({ subject: "CS", number: "124" });
    expect(courseInTitle("MATH 231 - Calc II")).toEqual({ subject: "MATH", number: "231" });
    expect(courseInTitle("Lunch with Sam")).toBeNull();
    expect(courseInTitle("Room 1092")).toBeNull();
  });

  it("writes weekly days the way Course Explorer does", () => {
    expect(catalogDays(["TU", "TH"])).toBe("TR");
    expect(catalogDays(["FR", "MO", "WE"])).toBe("MWF");
  });

  it("finds each weekly class once, and leaves out one-time and all-day events and other plans", () => {
    const found = findCalendarClasses([
      lecture,
      { ...lecture, uid: "copy" },
      { ...lecture, uid: "once", repeat: undefined },
      weekly("Gym", ["MO"], "07:00", "08:00"),
      { ...weekly("CS 124 exam", ["MO"], "00:00", "00:00"), allDay: true },
    ]);
    expect(found).toEqual([
      { subject: "CLCV", number: "224", title: "CLCV 224 Lecture", days: "TR", start: "15:30", end: "16:45", location: "", startDate: "2026-08-25", endDate: "2026-12-09" },
    ]);
  });

  it("picks the semester from when the class meets", () => {
    const semesters = [
      { id: "2026-fall", label: "Fall 2026" },
      { id: "2027-spring", label: "Spring 2027" },
    ];
    expect(semesterFor("2026-08-25", semesters)).toBe("2026-fall");
    expect(semesterFor("2027-01-20", semesters)).toBe("2027-spring");
    expect(semesterFor("2025-09-01", semesters)).toBeNull();
  });
});

describe("matching a calendar class to its section", () => {
  const [calendarLecture] = findCalendarClasses([lecture]);
  const [calendarDiscussion] = findCalendarClasses([weekly("CLCV 224 Discussion", ["FR"], "10:00", "10:50")]);

  it("matches by course, days, and start time, with its building and dates", () => {
    const match = matchCalendarClass(calendarLecture, clcv224, buildings, "2026-fall");
    expect(match.kind).toBe("matched");
    if (match.kind === "matched") {
      expect(match.classes).toEqual([
        expect.objectContaining({
          name: "CLCV 224",
          building: buildings["Lincoln Hall"],
          schedule: expect.objectContaining({ crn: "71430", days: "TR", start: "15:30", room: "1092", startDate: "2026-08-25", endDate: "2026-12-09" }),
        }),
      ]);
    }
  });

  it("asks which section when two meet at the same time", () => {
    const match = matchCalendarClass(calendarDiscussion, clcv224, buildings, "2026-fall");
    expect(match.kind).toBe("choose");
    if (match.kind === "choose") {
      expect(match.options.map((option) => option.label)).toEqual(["AD1 · Education Building 37", "AD2 · David Kinley Hall 113"]);
    }
  });

  it("uses the event's location to pick the section when it names the building", () => {
    const [atKinley] = findCalendarClasses([weekly("CLCV 224 Discussion", ["FR"], "10:00", "10:50", "David Kinley Hall 113")]);
    const match = matchCalendarClass(atKinley, clcv224, buildings, "2026-fall");
    expect(match.kind === "matched" && match.classes[0].schedule.crn).toBe("71440");
  });

  it("narrows the sections to the event's building, and to its room when the location says", () => {
    const math231: CatalogCourse = {
      title: "Calculus II",
      sections: [
        { crn: "1", section: "ADC", meetings: [{ type: "Discussion/Recitation", days: "TR", start: "09:00", end: "09:50", building: "Armory", room: "144" }] },
        { crn: "2", section: "ADD", meetings: [{ type: "Discussion/Recitation", days: "TR", start: "09:00", end: "09:50", building: "Armory", room: "145" }] },
        { crn: "3", section: "ADO", meetings: [{ type: "Discussion/Recitation", days: "TR", start: "09:00", end: "09:50", building: "David Kinley Hall", room: "113" }] },
      ],
    };
    const atArmory = { ...buildings, Armory: { name: "Armory", latitude: 40.1047, longitude: -88.2316 } };
    const [inArmory] = findCalendarClasses([weekly("MATH 231 Discussion", ["TU", "TH"], "09:00", "09:50", "Armory")]);
    const byBuilding = matchCalendarClass(inArmory, math231, atArmory, "2026-fall");
    expect(byBuilding.kind === "choose" && byBuilding.options.map((option) => option.crn)).toEqual(["1", "2"]);
    const [inRoom] = findCalendarClasses([weekly("MATH 231 Discussion", ["TU", "TH"], "09:00", "09:50", "Armory 145")]);
    const byRoom = matchCalendarClass(inRoom, math231, atArmory, "2026-fall");
    expect(byRoom.kind === "matched" && byRoom.classes[0].schedule.crn).toBe("2");
  });

  it("doesn't guess when no section meets then", () => {
    const [wrongTime] = findCalendarClasses([weekly("CLCV 224", ["MO", "WE"], "09:00", "09:50")]);
    expect(matchCalendarClass(wrongTime, clcv224, buildings, "2026-fall").kind).toBe("unmatched");
    expect(matchCalendarClass(wrongTime, null, buildings, "2026-fall").kind).toBe("unmatched");
  });
});

describe("the list of classes found in your calendar", () => {
  const catalog: CourseCatalog = {
    semesters: async () => [{ id: "2026-fall", label: "Fall 2026" }],
    subjects: async () => [],
    course: async (_semester, subject, number) => (subject === "CLCV" && number === "224" ? clcv224 : null),
    courseForCrn: async () => null,
    buildings: async () => buildings,
  };
  const events = [lecture, weekly("CLCV 224 Discussion", ["FR"], "10:00", "10:50"), weekly("MATH 231", ["MO", "WE", "FR"], "11:00", "11:50")];

  function setUp(existing: CampusClass[] = []) {
    const root = document.createElement("div");
    document.body.replaceChildren(root);
    const addClasses = vi.fn(async () => {});
    const panel = setUpCalendarClasses(root, { catalog, classes: () => existing, addClasses });
    return { root, panel, addClasses };
  }
  const rows = (root: HTMLElement) => [...root.querySelectorAll(".cal-classes__item")];

  it("lists what it found after an import, ready to add, and asks about the rest", async () => {
    const { root, panel } = setUp();
    await panel.calendarChanged(events, true);
    expect(root.querySelector(".cal-classes__status")!.textContent).toBe("Found 3 classes in your calendar.");
    expect(rows(root).map((row) => row.querySelector(".cal-classes__name")!.textContent)).toEqual([
      "CLCV 224 · TR 3:30–4:45 PM · Lincoln Hall",
      "CLCV 224 · F 10:00–10:50 AM",
      "MATH 231 · MWF 11:00–11:50 AM",
    ]);
    expect(rows(root)[0].querySelector<HTMLInputElement>("input[type=checkbox]")!.checked).toBe(true);
    expect(rows(root)[1].querySelector("select")).not.toBeNull();
    expect(rows(root)[2].querySelector(".cal-classes__note")!.textContent).toBe("No section of MATH 231 meets then. Add it from Add classes.");
  });

  it("adds the checked classes, with the section you picked", async () => {
    const { root, panel, addClasses } = setUp();
    await panel.calendarChanged(events, true);
    const pick = rows(root)[1].querySelector("select")!;
    pick.value = "71440";
    pick.dispatchEvent(new Event("change"));
    root.querySelector<HTMLButtonElement>(".cal-classes__add")!.click();
    await vi.waitFor(() => expect(addClasses).toHaveBeenCalled());
    const added = (addClasses.mock.calls[0] as unknown as [{ schedule: { crn: string } }[]])[0];
    expect(added.map((each) => each.schedule.crn)).toEqual(["71430", "71440"]);
    await vi.waitFor(() => expect(root.querySelector(".cal-classes__status")!.textContent).toBe("Added 2 classes. They're in My Classes and on the map."));
  });

  it("leaves out classes you already have", async () => {
    const have: CampusClass = {
      id: "c1",
      name: "CLCV 224",
      buildingName: "Lincoln Hall",
      latitude: 40.1066,
      longitude: -88.2284,
      addedAt: 1,
      schedule: { title: "", section: "AL1", crn: "71430", type: "Lecture", days: "TR", start: "15:30", end: "16:45", room: "1092", semester: "2026-fall" },
    } as CampusClass;
    const { root, panel } = setUp([have]);
    await panel.calendarChanged(events, true);
    expect(rows(root).map((row) => row.querySelector(".cal-classes__name")!.textContent)).not.toContain("CLCV 224 · TR 3:30–4:45 PM · Lincoln Hall");
  });

  it("waits for the button when the calendar was loaded rather than just imported, and clears on removal", async () => {
    const { root, panel } = setUp();
    await panel.calendarChanged(events, false);
    expect(rows(root)).toEqual([]);
    const find = root.querySelector<HTMLButtonElement>(".cal-classes__find")!;
    expect(find.textContent).toBe("Find classes in my calendar");
    find.click();
    await vi.waitFor(() => expect(rows(root)).toHaveLength(3));
    await panel.calendarChanged(null, false);
    expect(root.textContent).toBe("");
  });
});
