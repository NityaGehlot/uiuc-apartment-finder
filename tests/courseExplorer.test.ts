import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { matchCampusBuilding, parseSubject } from "../scripts/courseExplorer.ts";
import type { CampusBuilding } from "../src/myClasses.ts";

/** A trimmed copy of Course Explorer's answer for one subject, with the cases that matter. */
const xml = `<?xml version="1.0" encoding="UTF-8"?><ns2:subject id="MATH"><cascadingCourses>
<cascadingCourse id="MATH 231"><label>Calculus II</label><detailedSections>
<detailedSection id="46882"><sectionNumber>EDE</sectionNumber><meetings>
<meeting id="0"><start>10:00AM</start><end>10:50AM</end><daysOfTheWeek>TR        </daysOfTheWeek><roomNumber>144</roomNumber><buildingName>Armory</buildingName><type code="DIS">Discussion/Recitation</type></meeting>
</meetings></detailedSection>
<detailedSection id="46897"><sectionNumber>EL2</sectionNumber><meetings>
<meeting id="0"><start>10:00AM</start><end>10:50AM</end><daysOfTheWeek>MWF</daysOfTheWeek><roomNumber>141</roomNumber><buildingName>Wohlers Hall</buildingName><type code="LEC">Lecture</type></meeting>
</meetings></detailedSection>
<detailedSection id="50001"><sectionNumber>ONL</sectionNumber><meetings>
<meeting id="0"><start>ARRANGED</start><daysOfTheWeek>n.a.</daysOfTheWeek><buildingName>n.a.</buildingName><type code="ONL">Online</type></meeting>
</meetings></detailedSection>
</detailedSections></cascadingCourse>
<cascadingCourse id="MATH 415"><label>Applied Linear Algebra &amp; Things</label><detailedSections>
<detailedSection id="50002"><sectionNumber>AL1</sectionNumber><meetings>
<meeting id="0"><start>01:00PM</start><end>01:50PM</end><daysOfTheWeek>MWF</daysOfTheWeek><roomNumber>1002</roomNumber><buildingName>Lincoln Hall</buildingName><type code="LEC">Lecture</type></meeting>
<meeting id="1"><start>04:00PM</start><end>04:50PM</end><daysOfTheWeek>T</daysOfTheWeek><roomNumber>ARR</roomNumber><buildingName>Literatures, Cultures, &amp; Ling</buildingName><type code="LAB">Laboratory</type></meeting>
</meetings></detailedSection>
</detailedSections></cascadingCourse>
</cascadingCourses></ns2:subject>`;

describe("parseSubject", () => {
  const courses = parseSubject(xml);

  it("reads every course with its title and sections", () => {
    expect(Object.keys(courses)).toEqual(["231", "415"]);
    expect(courses["231"].title).toBe("Calculus II");
    expect(courses["415"].title).toBe("Applied Linear Algebra & Things");
    expect(courses["231"].sections.map((section) => section.section)).toEqual(["EDE", "EL2", "ONL"]);
  });

  it("keeps each section's CRN, days, times, building, room, and type", () => {
    expect(courses["231"].sections[0]).toEqual({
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
    });
  });

  it("keeps sections with several meetings, like a lecture plus a lab", () => {
    expect(courses["415"].sections[0].meetings.map((meeting) => [meeting.days, meeting.start, meeting.building])).toEqual([
      ["MWF", "13:00", "Lincoln Hall"],
      ["T", "16:00", "Literatures, Cultures, & Ling"],
    ]);
  });

  it("marks online or unscheduled meetings as having no days, times, or building", () => {
    expect(courses["231"].sections[2].meetings[0]).toEqual({
      type: "Online",
      days: "",
      start: null,
      end: null,
      building: null,
      room: null,
    });
  });
});

describe("matchCampusBuilding", () => {
  const campus: CampusBuilding[] = JSON.parse(readFileSync("public/data/campus-buildings.json", "utf8")).buildings;
  const match = (name: string) => matchCampusBuilding(name, campus)?.name ?? null;

  it.each([
    ["Armory", "Armory"],
    ["Wohlers Hall", "Wohlers Hall"],
    ["Siebel Center for Comp Sci", "Siebel Center for Computer Science"],
    ["Sidney Lu Mech Engr Bldg", "Sidney Lu Mechanical Engineering Building"],
    ["Materials Science & Eng Bld", "Materials Science & Engineering Building"],
    ["Literatures, Cultures, & Ling", "Literatures, Cultures & Linguistics Building"],
    ["Henry Administration Bldg", "Henry Administration Building"],
    ["Loomis Laboratory", "Loomis Laboratory of Physics"],
    ["Library", "Main Library"],
    ["Campus Instructional Facility", "Campus Instructional Facility"],
    ["Business Instructional Fac", "Business Instructional Facility"],
    ["Krannert Center for Perf Arts", "Krannert Center for the Performing Arts"],
    ["Nat Center for Suprcomp Appl", "National Center for Supercomputing Applications"],
    ["Newmark Civil Engineering Bldg", "Newmark Civil Engineering Laboratory"],
    ["Vet Med Basic Sciences Bldg", "Veterinary Medicine Basic Sciences Building"],
    ["Lincoln Avenue Residence Hall", "Lincoln Avenue Residence Halls"],
    ["National Soybean Res Ctr", "National Soybean Research Center"],
    ["Nuclear Radiations Laboratory", "Nuclear Radiation Laboratory"],
    ["Agricultural Engr Sciences Bld", "Agricultural Engineering Sciences"],
    ["Inst Gov & Public Affairs Bldg", "Institute of Government and Public Affairs"],
    ["Student Dining & Res Program", "Student Dining and Residential Programs (SDRP)"],
    ["Law Building", "University of Illinois College of Law"],
    ["ACES Lib, Info & Alum Ctr", "Funk Library"],
    ["Sch of Info Sciences Bldg", "Graduate School of Library and Information Science"],
    ["Allen Residence Hall", "Allen Hall"],
    ["Chemical and Life Sci Lab", "Chemical & Life Sciences Building A"],
    ["Art-East Annex, Studio 2", "Art Annex Studio 2"],
  ])("finds %s on the map as %s", (courseExplorerName, mapName) => {
    expect(match(courseExplorerName)).toBe(mapName);
  });

  it("finds nothing for classes without a place", () => {
    expect(match("n.a.")).toBeNull();
    expect(match("Location Pending")).toBeNull();
  });

  it.each([
    "Danville IL",
    "Washington DC",
    "200 S Wacker",
    "Outdoor Space",
    "Illini Center",
    "Pennsylvania Lounge Bld - PAR",
    "South Farms",
    "Krannert Art Museum",
    "Civil & Envir Eng Bldg",
  ])("doesn't guess a building for %s, which isn't on the map", (name) => {
    expect(match(name)).toBeNull();
  });
});
