import { isTooLong } from "./characters.ts";
import { type ClassSchedule, describeSchedule } from "./courseCatalog.ts";
import type { LatLng } from "./distance.ts";
import { walkingMinutes } from "./walkTimes.ts";

/** A class a student added, with where it meets (stored at users/{uid}/classes/{id}). */
export interface CampusClass {
  id: string;
  /** e.g. "CS 124" */
  name: string;
  /** A campus building's name from public/data/campus-buildings.json, e.g. "Siebel Center for Computer Science". */
  buildingName: string;
  latitude: number;
  longitude: number;
  addedAt: number;
  /** Days, times, section, and room when the class was picked from Course Explorer; absent when typed in. */
  schedule?: ClassSchedule;
}

/** A named building on the map (public/data/campus-buildings.json). */
export interface CampusBuilding extends LatLng {
  name: string;
  kind: string;
}

export const MAX_CLASS_NAME_LENGTH = 40;

/** Buildings where classes don't meet (homes, shops, churches…), left out of the building list. */
const NOT_CLASS_BUILDINGS = new Set([
  "apartments",
  "apartments;yes",
  "dormitory",
  "house",
  "detached",
  "residential",
  "retail",
  "commercial",
  "church",
  "chapel",
  "mosque",
  "hotel",
  "warehouse",
  "carport",
  "farm_auxiliary",
  "bank",
  "fire_station",
  "train_station",
  "data_center",
  "kindergarten",
  "barracks",
  "healthcare",
]);

/** The buildings a class could meet in, sorted by name for the search list. */
export function classBuildings(buildings: CampusBuilding[]): CampusBuilding[] {
  return buildings
    .filter((building) => !NOT_CLASS_BUILDINGS.has(building.kind) && !/\bapartments?\b/i.test(building.name))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Short names students use for campus buildings, by the building's full name in campus-buildings.json.
 * FLB is the Foreign Languages Building's old name; the building is now Literatures, Cultures & Linguistics.
 */
const BUILDING_ABBREVIATIONS: Record<string, string[]> = {
  "Campus Instructional Facility": ["CIF"],
  "Electrical and Computer Engineering Building": ["ECEB"],
  "Digital Computer Laboratory": ["DCL"],
  "Business Instructional Facility": ["BIF"],
  "Activities and Recreation Center": ["ARC"],
  "Campus Recreation Center East": ["CRCE"],
  "National Center for Supercomputing Applications": ["NCSA"],
  "Materials Science & Engineering Building": ["MSEB"],
  "Mechanical Engineering Lab": ["MEL"],
  "Temple Hoyne Buell Hall": ["THB"],
  "Krannert Center for the Performing Arts": ["KCPA"],
  "Literatures, Cultures & Linguistics Building": ["LCLB", "FLB"],
  "Roger Adams Laboratory": ["RAL"],
  "Siebel Center for Computer Science": ["SC"],
  "Illini Union": ["Union"],
};

const normalize = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();

function abbreviationsOf(building: CampusBuilding): string[] {
  return BUILDING_ABBREVIATIONS[building.name] ?? [];
}

/** Finds the building a person picked or typed (its full name or abbreviation, any capitals), or null if it's not one. */
export function findBuilding(typed: string, buildings: CampusBuilding[]): CampusBuilding | null {
  const wanted = normalize(typed);
  return (
    buildings.find((building) => building.name.toLowerCase() === wanted) ??
    buildings.find((building) => abbreviationsOf(building).some((abbreviation) => abbreviation.toLowerCase() === wanted)) ??
    null
  );
}

export interface BuildingSuggestion {
  building: CampusBuilding;
  /** The building's short name, e.g. "CIF", shown next to it in the list. */
  abbreviation?: string;
}

const MAX_SUGGESTIONS = 6;

/**
 * Buildings matching what's been typed, best first: an exact abbreviation ("cif"), then names starting
 * with it, then a word starting with it, then an abbreviation starting with it, then names containing it.
 */
export function suggestBuildings(typed: string, buildings: CampusBuilding[]): BuildingSuggestion[] {
  const wanted = normalize(typed);
  if (!wanted) {
    return [];
  }
  const ranked = classBuildings(buildings).flatMap((building) => {
    const name = building.name.toLowerCase();
    const abbreviations = abbreviationsOf(building).map((abbreviation) => abbreviation.toLowerCase());
    let rank: number | null = null;
    if (abbreviations.includes(wanted)) {
      rank = 0;
    } else if (name.startsWith(wanted)) {
      rank = 1;
    } else if (name.split(/[\s,&-]+/).some((word) => word.startsWith(wanted))) {
      rank = 2;
    } else if (wanted.length >= 2 && abbreviations.some((abbreviation) => abbreviation.startsWith(wanted))) {
      rank = 3;
    } else if (name.includes(wanted)) {
      rank = 4;
    }
    return rank === null ? [] : [{ rank, suggestion: { building, abbreviation: abbreviationsOf(building)[0] } }];
  });
  // Sorting is stable, so buildings with the same rank stay in alphabetical order.
  return ranked.sort((a, b) => a.rank - b.rank).slice(0, MAX_SUGGESTIONS).map((entry) => entry.suggestion);
}

/** Checks the "Add a class" form and explains the first problem, or returns null when it's fine. */
export function validateClass(name: string, building: CampusBuilding | null): string | null {
  if (!name.trim()) {
    return "Enter the class name, e.g. CS 124.";
  }
  if (isTooLong(name.trim(), MAX_CLASS_NAME_LENGTH)) {
    return `Class names can be at most ${MAX_CLASS_NAME_LENGTH} characters.`;
  }
  if (!building) {
    return "Pick the building from the suggestions as you type, e.g. Siebel Center for Computer Science, or its short name like CIF.";
  }
  return null;
}

/** The walk along streets from a place to each class (estimated until measured), in the order the classes were added. */
export function walksToClasses(place: LatLng, classes: CampusClass[]): { campusClass: CampusClass; minutes: number }[] {
  return [...classes].sort((a, b) => a.addedAt - b.addedAt).map((campusClass) => ({ campusClass, minutes: walkingMinutes(place, campusClass) }));
}

/** The average walk from a place to all of a student's classes, or null when they haven't added any. */
export function averageWalkMinutes(place: LatLng, classes: CampusClass[]): number | null {
  if (classes.length === 0) {
    return null;
  }
  const total = classes.reduce((sum, campusClass) => sum + walkingMinutes(place, campusClass), 0);
  return Math.round(total / classes.length);
}

/** Course Explorer's codes for rooms that have names instead of numbers. */
const NAMED_ROOMS: Record<string, string> = { THEAT: "Theater", AUD: "Auditorium" };

/** Where a class meets: "Armory, Room 144", "Lincoln Hall, Theater", or just the building. */
export function classPlace(buildingName: string, room: string | null | undefined): string {
  if (!room) {
    return buildingName;
  }
  return `${buildingName}, ${NAMED_ROOMS[room.toUpperCase()] ?? `Room ${room}`}`;
}

/** "Aug 24 – Dec 9, 2026", or with both years when a class crosses into the next one. */
export function classDates(startDate: string, endDate: string): string {
  const date = (iso: string, withYear: boolean) =>
    new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}) });
  const sameYear = startDate.slice(0, 4) === endDate.slice(0, 4);
  return `${date(startDate, !sameYear)} – ${date(endDate, true)}`;
}

/**
 * A class card's line under its name: "EDE Discussion/Recitation · TR 10:00–10:50 AM · Armory, Room 144",
 * then the dates it runs when the pasted schedule gave them; just the building for a class added by hand.
 */
export function classMeeting(campusClass: CampusClass): string {
  const schedule = campusClass.schedule;
  if (!schedule) {
    return campusClass.buildingName;
  }
  return [
    `${schedule.section} ${schedule.type}`,
    describeSchedule(schedule),
    classPlace(campusClass.buildingName, schedule.room),
    ...(schedule.startDate && schedule.endDate ? [classDates(schedule.startDate, schedule.endDate)] : []),
  ].join(" · ");
}

/** The short line above the class list: how many, or how to start. */
export function classesStatus(count: number): string {
  if (count === 0) {
    return "No classes yet. Add one above to see walking times from each apartment.";
  }
  return `${count} class${count === 1 ? "" : "es"} · pink on the map`;
}
