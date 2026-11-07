import { describe, expect, it } from "vitest";
import { estimatedWalkingMinutes } from "../src/distance.ts";
import { averageWalkMinutes, type CampusBuilding, type CampusClass, classBuildings, classesStatus, classMeeting, findBuilding, validateClass, walksToClasses } from "../src/myClasses.ts";

const siebel: CampusBuilding = { name: "Siebel Center for Computer Science", kind: "university", latitude: 40.1138, longitude: -88.2249 };
const lincolnHall: CampusBuilding = { name: "Lincoln Hall", kind: "university", latitude: 40.1066, longitude: -88.2284 };
const coffeeShop: CampusBuilding = { name: "7 Brew Coffee", kind: "retail", latitude: 40.11, longitude: -88.23 };

function campusClass(name: string, building: CampusBuilding, addedAt: number): CampusClass {
  return { id: name, name, buildingName: building.name, latitude: building.latitude, longitude: building.longitude, addedAt };
}

const apartment = { latitude: 40.1104, longitude: -88.2408 };
const classes = [campusClass("MATH 241", lincolnHall, 2), campusClass("CS 124", siebel, 1)];

describe("picking a class's building", () => {
  it("lists buildings where classes can meet, by name, leaving out shops and homes", () => {
    expect(classBuildings([siebel, coffeeShop, lincolnHall]).map((building) => building.name)).toEqual(["Lincoln Hall", "Siebel Center for Computer Science"]);
  });

  it("finds the building typed, ignoring capitals and extra spaces", () => {
    expect(findBuilding("  lincoln   hall ", [siebel, lincolnHall])).toBe(lincolnHall);
    expect(findBuilding("Lincoln", [siebel, lincolnHall])).toBeNull();
  });

  it("explains what's missing from the form", () => {
    expect(validateClass("  ", siebel)).toMatch(/class name/);
    expect(validateClass("CS 124", null)).toMatch(/Pick the building/);
    expect(validateClass("x".repeat(41), siebel)).toMatch(/at most 40/);
    expect(validateClass("CS 124", siebel)).toBeNull();
  });
});

describe("walking times to classes", () => {
  it("gives each class's walk in the order they were added", () => {
    const walks = walksToClasses(apartment, classes);
    expect(walks.map(({ campusClass }) => campusClass.name)).toEqual(["CS 124", "MATH 241"]);
    expect(walks[0].minutes).toBe(estimatedWalkingMinutes(apartment, siebel));
  });

  it("averages the walk across all classes", () => {
    const expected = Math.round((estimatedWalkingMinutes(apartment, siebel) + estimatedWalkingMinutes(apartment, lincolnHall)) / 2);
    expect(averageWalkMinutes(apartment, classes)).toBe(expected);
  });

  it("has no average before any classes are added", () => {
    expect(averageWalkMinutes(apartment, [])).toBeNull();
  });
});

describe("classMeeting", () => {
  const base = { id: "a", name: "MATH 231", buildingName: "Armory", latitude: 40.104, longitude: -88.236, addedAt: 1 };

  it("shows the section, meeting, days, times, and room; the course title goes beside the class name", () => {
    const picked = {
      ...base,
      schedule: { title: "Calculus II", section: "EDE", crn: "46882", type: "Discussion/Recitation", days: "TR", start: "10:00", end: "10:50", room: "144", semester: "Fall 2026" },
    };
    expect(classMeeting(picked)).toBe("EDE Discussion/Recitation · TR 10:00–10:50 AM · Armory 144");
  });

  it("shows just the building for a class added by hand", () => {
    expect(classMeeting(base)).toBe("Armory");
  });
});

describe("classesStatus", () => {
  it("says how many classes in a few words, so the list has room for the classes", () => {
    expect(classesStatus(3)).toBe("3 classes · pink on the map");
    expect(classesStatus(1)).toBe("1 class · pink on the map");
  });

  it("points up to Add classes when there are none, since it sits above the list", () => {
    expect(classesStatus(0)).toBe("No classes yet. Add one above to see walking times from each apartment.");
  });
});
