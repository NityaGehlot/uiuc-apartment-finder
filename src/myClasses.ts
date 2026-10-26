import { estimatedWalkingMinutes, type LatLng } from "./distance.ts";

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
  return buildings.filter((building) => !NOT_CLASS_BUILDINGS.has(building.kind)).sort((a, b) => a.name.localeCompare(b.name));
}

/** Finds the building a person picked (ignoring capitals and extra spaces), or null if it's not in the list. */
export function findBuilding(typed: string, buildings: CampusBuilding[]): CampusBuilding | null {
  const wanted = typed.trim().replace(/\s+/g, " ").toLowerCase();
  return buildings.find((building) => building.name.toLowerCase() === wanted) ?? null;
}

/** Checks the "Add a class" form and explains the first problem, or returns null when it's fine. */
export function validateClass(name: string, building: CampusBuilding | null): string | null {
  if (!name.trim()) {
    return "Enter the class name, e.g. CS 124.";
  }
  if (name.trim().length > MAX_CLASS_NAME_LENGTH) {
    return `Class names can be at most ${MAX_CLASS_NAME_LENGTH} characters.`;
  }
  if (!building) {
    return "Pick the building from the list as you type, e.g. Siebel Center for Computer Science.";
  }
  return null;
}

/** Estimated walk from a place to each class, in the order the classes were added. */
export function walksToClasses(place: LatLng, classes: CampusClass[]): { campusClass: CampusClass; minutes: number }[] {
  return [...classes].sort((a, b) => a.addedAt - b.addedAt).map((campusClass) => ({ campusClass, minutes: estimatedWalkingMinutes(place, campusClass) }));
}

/** The average walk from a place to all of a student's classes, or null when they haven't added any. */
export function averageWalkMinutes(place: LatLng, classes: CampusClass[]): number | null {
  if (classes.length === 0) {
    return null;
  }
  const total = classes.reduce((sum, campusClass) => sum + estimatedWalkingMinutes(place, campusClass), 0);
  return Math.round(total / classes.length);
}
