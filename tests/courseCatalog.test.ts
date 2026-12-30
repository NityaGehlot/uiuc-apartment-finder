import { describe, expect, it } from "vitest";
import { type CatalogCourse, type CourseBuildings, describeSchedule, parseCourseQuery, sectionToClasses, sectionSummary } from "../src/courseCatalog.ts";
import { parseSelfServicePage } from "../src/selfServicePaste.ts";

const calculus: CatalogCourse = {
  title: "Calculus II",
  sections: [
    {
      crn: "46882",
      section: "EDE",
      meetings: [
        {
          type: "Discussion/Recitation",
          days: "TR",
          start: "10:00",
          end: "10:50",
          building: "Armory",
          room: "144",
        },
      ],
    },
    {
      crn: "50002",
      section: "AL1",
      meetings: [
        {
          type: "Lecture",
          days: "MWF",
          start: "13:00",
          end: "13:50",
          building: "Lincoln Hall",
          room: "1002",
        },
        {
          type: "Laboratory",
          days: "T",
          start: "16:00",
          end: "16:50",
          building: "Siebel Center for Comp Sci",
          room: "ARR",
        },
      ],
    },
    {
      crn: "50001",
      section: "ONL",
      meetings: [
        {
          type: "Online",
          days: "",
          start: null,
          end: null,
          building: null,
          room: null,
        },
      ],
    },
    {
      crn: "50003",
      section: "X",
      meetings: [
        {
          type: "Lecture",
          days: "MW",
          start: "09:00",
          end: "09:50",
          building: "Somewhere New",
          room: "1",
        },
      ],
    },
  ],
};
const buildings: CourseBuildings = {
  Armory: { name: "Armory", latitude: 40.104, longitude: -88.236 },
  "Lincoln Hall": {
    name: "Lincoln Hall",
    latitude: 40.1067,
    longitude: -88.2284,
  },
  "Siebel Center for Comp Sci": {
    name: "Siebel Center for Computer Science",
    latitude: 40.1138,
    longitude: -88.2249,
  },
  "Somewhere New": null,
};

describe("parseCourseQuery", () => {
  it("understands a course however it's typed", () => {
    expect(parseCourseQuery("MATH 231")).toEqual({
      subject: "MATH",
      number: "231",
    });
    expect(parseCourseQuery(" math231 ")).toEqual({
      subject: "MATH",
      number: "231",
    });
    expect(parseCourseQuery("cs 124")).toEqual({
      subject: "CS",
      number: "124",
    });
  });

  it("understands dashes, stray periods, and a section after the course", () => {
    expect(parseCourseQuery("Math-231")).toEqual({ subject: "MATH", number: "231" });
    expect(parseCourseQuery("math 231.")).toEqual({ subject: "MATH", number: "231" });
    expect(parseCourseQuery("MATH 231 EDE")).toEqual({ subject: "MATH", number: "231", section: "EDE" });
    expect(parseCourseQuery("cs-124-al1")).toEqual({ subject: "CS", number: "124", section: "AL1" });
    expect(parseCourseQuery("CS 124 section AL1")).toEqual({ subject: "CS", number: "124", section: "AL1" });
    expect(parseCourseQuery("CS 124, 1")).toEqual({ subject: "CS", number: "124", section: "1" });
  });

  it("understands a CRN", () => {
    expect(parseCourseQuery("46882")).toEqual({ crn: "46882" });
    expect(parseCourseQuery("CRN 46882")).toEqual({ crn: "46882" });
  });

  it("returns nothing for something that isn't a course yet", () => {
    expect(parseCourseQuery("math")).toBeNull();
    expect(parseCourseQuery("math 231 and cs 124")).toBeNull();
    expect(parseCourseQuery("math 2311")).toBeNull();
    expect(parseCourseQuery("")).toBeNull();
  });
});

describe("describeSchedule", () => {
  it("reads like a class schedule", () => {
    expect(describeSchedule({ days: "TR", start: "10:00", end: "10:50" })).toBe("TR 10:00–10:50 AM");
    expect(describeSchedule({ days: "MWF", start: "11:00", end: "13:50" })).toBe("MWF 11:00 AM–1:50 PM");
    expect(describeSchedule({ days: "", start: null, end: null })).toBe("No set time");
  });
});

describe("sectionSummary", () => {
  it("shows each meeting's type, days, time, and place, for picking a section", () => {
    expect(sectionSummary(calculus.sections[0])).toBe("EDE · Discussion/Recitation · TR 10:00–10:50 AM · Armory 144");
    expect(sectionSummary(calculus.sections[2])).toBe("ONL · Online · No set time");
  });

  it("leaves out a room that's only \"ARR\" (arranged), which isn't a real room", () => {
    expect(sectionSummary(calculus.sections[1])).toBe(
      "AL1 · Lecture · MWF 1:00–1:50 PM · Lincoln Hall 1002 · Laboratory · T 4:00–4:50 PM · Siebel Center for Comp Sci",
    );
  });
});

describe("sectionToClasses", () => {
  const add = (index: number) =>
    sectionToClasses({
      semester: "Fall 2026",
      subject: "MATH",
      number: "231",
      course: calculus,
      section: calculus.sections[index],
      buildings,
    });

  it("makes a class with its building and full schedule", () => {
    expect(add(0)).toEqual({
      classes: [
        {
          name: "MATH 231",
          building: { name: "Armory", latitude: 40.104, longitude: -88.236 },
          schedule: {
            title: "Calculus II",
            section: "EDE",
            crn: "46882",
            type: "Discussion/Recitation",
            days: "TR",
            start: "10:00",
            end: "10:50",
            room: "144",
            semester: "Fall 2026",
          },
        },
      ],
      skipped: [],
    });
  });

  it("makes one class per meeting when a section meets in more than one place", () => {
    const { classes } = add(1);
    expect(classes.map((each) => [each.name, each.building.name, each.schedule.type])).toEqual([
      ["MATH 231", "Lincoln Hall", "Lecture"],
      ["MATH 231", "Siebel Center for Computer Science", "Laboratory"],
    ]);
    expect(classes[1].schedule.room).toBeNull();
  });

  it("saves the dates the class runs with its schedule, when they're known", () => {
    const { classes } = sectionToClasses({
      semester: "Fall 2026",
      subject: "MATH",
      number: "231",
      course: calculus,
      section: calculus.sections[0],
      buildings,
      dates: { startDate: "2026-08-24", endDate: "2026-12-09" },
    });
    expect(classes[0].schedule).toMatchObject({ startDate: "2026-08-24", endDate: "2026-12-09" });
    expect(add(0).classes[0].schedule).not.toHaveProperty("startDate");
  });

  it("skips online meetings and buildings not on the map, and says why", () => {
    expect(add(2)).toEqual({
      classes: [],
      skipped: ["MATH 231 ONL meets online or has no set place, so it isn't on the map."],
    });
    expect(add(3).skipped).toEqual(["MATH 231 X meets in Somewhere New, which isn't on the map yet. Add it with Pick a building instead."]);
  });
});

describe("parseSelfServicePage", () => {
  /** Copied text from Self-Service's Schedule Details page (from Nitya's screenshot); the day boxes copy as plain letters. */
  const page = `Calculus II | Mathematics 231 Section EDE | Class Begin: 08/24/2026 | Class End: 12/09/2026
08/24/2026 -- 12/09/2026	S	M	T	W	T	F	S	10:00 AM - 10:50 AM Type: Class Location: Urbana-Champaign Building: Armory Room: 144
Instructor: Hickey, Olivia (Primary)
CRN: 46882
Registered
CS Stars Seminar | Computer Science 199 Section STR | Class Begin: 08/24/2026 | Class End: 12/09/2026
08/24/2026 -- 12/09/2026	S	M	T	W	T	F	S	05:00 PM - 06:00 PM Type: Class Location: Urbana-Champaign Building: Siebel Center for Comp Sci Room: ARR
CRN: 31511
Data Science Discovery | Statistics 107 Section Y20 | Class Begin: 08/24/2026 | Class End: 12/09/2026
CRN: 71690`;
  const subjects = [
    { id: "MATH", name: "Mathematics" },
    { id: "CS", name: "Computer Science" },
    { id: "STAT", name: "Statistics" },
  ];

  it("finds each class's subject, number, section, and CRN", () => {
    expect(parseSelfServicePage(page, subjects)).toEqual([
      { subject: "MATH", number: "231", section: "EDE", crn: "46882", startDate: "2026-08-24", endDate: "2026-12-09" },
      { subject: "CS", number: "199", section: "STR", crn: "31511", startDate: "2026-08-24", endDate: "2026-12-09" },
      { subject: "STAT", number: "107", section: "Y20", crn: "71690", startDate: "2026-08-24", endDate: "2026-12-09" },
    ]);
  });

  it("keeps the dates each class begins and ends", () => {
    expect(parseSelfServicePage(page, subjects)[0]).toEqual({ subject: "MATH", number: "231", section: "EDE", crn: "46882", startDate: "2026-08-24", endDate: "2026-12-09" });
    // A class that runs part of the semester, with its dates on a later line.
    expect(parseSelfServicePage("Calculus II | Mathematics 231 Section EDE |\nClass Begin: 10/19/2026 | Class End: 12/09/2026\nCRN: 46882", subjects)[0]).toMatchObject({
      startDate: "2026-10-19",
      endDate: "2026-12-09",
    });
  });

  it("still finds classes from just their CRNs", () => {
    expect(parseSelfServicePage("CRN: 46882\nCRN: 31511", subjects)).toEqual([{ crn: "46882" }, { crn: "31511" }]);
  });

  it("finds nothing in text that isn't a schedule", () => {
    expect(parseSelfServicePage("hello there", subjects)).toEqual([]);
  });
});
