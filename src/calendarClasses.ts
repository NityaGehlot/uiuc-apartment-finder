import { type CatalogCourse, type CatalogMeeting, type CatalogSection, type CourseBuildings, type NewClass, type Semester, sectionToClasses } from "./courseCatalog.ts";
import type { CalendarEvent } from "./icsCalendar.ts";

/**
 * Google Calendar part 2: the classes in someone's imported calendar, matched to Course Explorer
 * sections so they can become classes on the map. A class is a weekly repeating event with a course
 * in its title ("CLCV 224 Lecture"); it's matched by course, days, and start time, since most class
 * events have no location.
 */
export interface CalendarClass {
  subject: string;
  number: string;
  /** The event's own title, e.g. "CLCV 224 Lecture". */
  title: string;
  /** Course Explorer's days, e.g. "TR". */
  days: string;
  /** "15:30" */
  start: string;
  end: string;
  location: string;
  /** "2026-08-25": the first meeting, and the last when the calendar says. */
  startDate: string;
  endDate?: string;
}

/** A calendar class matched to its section, two or more sections it could be (same time), or none. */
export type CalendarMatch =
  | { kind: "matched"; classes: NewClass[] }
  | { kind: "choose"; options: { crn: string; label: string; classes: NewClass[] }[] }
  | { kind: "unmatched"; reason: string };

/** "CLCV 224" from "CLCV 224 Lecture", "CS 124" from "cs124 lab"; null when the title names no course. */
export function courseInTitle(title: string): { subject: string; number: string } | null {
  const found = /(?:^|[^A-Za-z0-9])([A-Za-z]{2,4}) ?(\d{3})(?![0-9])/.exec(title);
  return found ? { subject: found[1].toUpperCase(), number: found[2] } : null;
}

const DAY_LETTERS: Record<string, string> = { MO: "M", TU: "T", WE: "W", TH: "R", FR: "F", SA: "S", SU: "U" };

/** Weekly days as Course Explorer writes them: ["TU", "TH"] is "TR", always in week order. */
export function catalogDays(days: string[]): string {
  return Object.entries(DAY_LETTERS)
    .filter(([day]) => days.includes(day))
    .map(([, letter]) => letter)
    .join("");
}

/** Each weekly class in the calendar once: repeating weekly, at a set time, with a course in its title. */
export function findCalendarClasses(events: CalendarEvent[]): CalendarClass[] {
  const found = new Map<string, CalendarClass>();
  for (const event of events) {
    const course = courseInTitle(event.title);
    if (!course || event.allDay || event.repeat?.freq !== "WEEKLY" || event.repeat.days.length === 0) {
      continue;
    }
    const days = catalogDays(event.repeat.days);
    const start = event.start.slice(11, 16);
    const key = `${course.subject} ${course.number} ${days} ${start}`;
    if (!found.has(key)) {
      found.set(key, {
        ...course,
        title: event.title,
        days,
        start,
        end: event.end.slice(11, 16),
        location: event.location,
        startDate: event.start.slice(0, 10),
        ...(event.repeat.until ? { endDate: event.repeat.until.slice(0, 10) } : {}),
      });
    }
  }
  return [...found.values()];
}

/** The semester a class meeting on this date is in ("2026-fall"), when its courses are downloaded. */
export function semesterFor(date: string, semesters: Semester[]): string | null {
  const [year, month] = date.split("-").map(Number);
  const season = month <= 5 ? "spring" : month <= 7 ? "summer" : "fall";
  const id = `${year}-${season}`;
  return semesters.some((semester) => semester.id === id) ? id : null;
}

/** Matches a calendar class to the section meeting on the same days at the same start time. */
export function matchCalendarClass(found: CalendarClass, course: CatalogCourse | null, buildings: CourseBuildings, semester: string): CalendarMatch {
  const label = `${found.subject} ${found.number}`;
  const unmatched: CalendarMatch = { kind: "unmatched", reason: `No section of ${label} meets then. Add it from Add classes.` };
  if (!course) {
    return unmatched;
  }
  let candidates = course.sections.flatMap((section) =>
    section.meetings.filter((meeting) => meeting.days === found.days && meeting.start === found.start).map((meeting) => ({ section, meeting })),
  );
  if (candidates.length === 0) {
    return unmatched;
  }
  // Sections at the same time: the event's location narrows them to its building, then to its room
  // ("Armory 145"), when it says.
  const place = found.location.toLowerCase();
  const atBuilding = candidates.filter(({ meeting }) => place && meeting.building && place.includes(meeting.building.toLowerCase()));
  if (atBuilding.length > 0) {
    candidates = atBuilding;
  }
  const atRoom = candidates.filter(({ meeting }) => meeting.room && new RegExp(`(^|\\D)${meeting.room.replace(/[^A-Za-z0-9]/g, "")}(\\D|$)`, "i").test(place));
  if (atRoom.length === 1) {
    candidates = atRoom;
  }
  const classesFor = (section: CatalogSection, meeting: CatalogMeeting) =>
    sectionToClasses({
      semester,
      subject: found.subject,
      number: found.number,
      course,
      section,
      buildings,
      dates: { startDate: found.startDate, endDate: found.endDate },
    }).classes.filter((each) => each.schedule.type === meeting.type && each.schedule.days === meeting.days && each.schedule.start === meeting.start);
  if (candidates.length === 1) {
    const classes = classesFor(candidates[0].section, candidates[0].meeting);
    return classes.length
      ? { kind: "matched", classes }
      : { kind: "unmatched", reason: `${label} meets in ${candidates[0].meeting.building ?? "a place"} that isn't on the map yet. Add it with Pick a building.` };
  }
  return {
    kind: "choose",
    options: candidates.map(({ section, meeting }) => ({
      crn: section.crn,
      label: [section.section, [meeting.building, meeting.room].filter(Boolean).join(" ")].filter(Boolean).join(" · "),
      classes: classesFor(section, meeting),
    })),
  };
}
