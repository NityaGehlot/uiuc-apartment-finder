import type { CampusBuilding } from "./myClasses.ts";

/**
 * UIUC's courses, sections, meeting times, and buildings for a semester, downloaded from Course
 * Explorer by `npm run fetch-courses` (public/data/courses/<semester>/), so students can pick their
 * section and have its building, days, and times filled in.
 */
export interface CatalogMeeting {
  /** e.g. "Lecture", "Discussion/Recitation", "Laboratory", "Online". */
  type: string;
  /** "MWF", "TR"; "" when there are no set days. */
  days: string;
  /** 24-hour "13:00", or null. */
  start: string | null;
  end: string | null;
  /** Course Explorer's building name, or null for online, arranged, or pending. */
  building: string | null;
  room: string | null;
}

export interface CatalogSection {
  /** The CRN students see in Self-Service. */
  crn: string;
  section: string;
  meetings: CatalogMeeting[];
}

export interface CatalogCourse {
  title: string;
  sections: CatalogSection[];
}

/** Course Explorer building names mapped to buildings on our map (null when it isn't on the map). */
export type CourseBuildings = Record<string, Pick<CampusBuilding, "name" | "latitude" | "longitude"> | null>;

/** What the app keeps about a class picked from Course Explorer. */
export interface ClassSchedule {
  title: string;
  section: string;
  crn: string;
  type: string;
  days: string;
  start: string | null;
  end: string | null;
  room: string | null;
  semester: string;
  /** "2026-08-24": when the class begins and ends, if the pasted Self-Service schedule said. */
  startDate?: string;
  endDate?: string;
}

/**
 * "MATH 231", "math-231", "MATH 231 EDE" (with its section), or a CRN like "46882" / "CRN 46882"; null when
 * it's not one yet.
 */
export function parseCourseQuery(text: string): { subject: string; number: string; section?: string } | { crn: string } | null {
  const trimmed = text.trim().replace(/[.,]+$/, "");
  const crn = /^(?:crn\s*:?\s*)?(\d{5})$/i.exec(trimmed);
  if (crn) {
    return { crn: crn[1] };
  }
  const course = /^([a-z]{2,4})[\s-]*(\d{3}[a-z]?)(?:[\s,-]+(?:sec(?:tion|\.)?\s+)?([a-z0-9]{1,3}[@#!]?))?$/i.exec(trimmed);
  if (!course) {
    return null;
  }
  const [, subject, number, section] = course.map((part) => part?.toUpperCase());
  return { subject, number, ...(section ? { section } : {}) };
}

/** "13:00" → { "1:00", "PM" }. */
function twelveHour(time: string): { clock: string; half: "AM" | "PM" } {
  const [hours, minutes] = time.split(":").map(Number);
  return {
    clock: `${hours % 12 || 12}:${String(minutes).padStart(2, "0")}`,
    half: hours < 12 ? "AM" : "PM",
  };
}

/** "TR 10:00–10:50 AM", "MWF 11:00 AM–1:50 PM", or "No set time". */
export function describeSchedule(meeting: { days: string; start: string | null; end: string | null }): string {
  if (!meeting.start || !meeting.end) {
    return "No set time";
  }
  const start = twelveHour(meeting.start);
  const end = twelveHour(meeting.end);
  const times = start.half === end.half ? `${start.clock}–${end.clock} ${end.half}` : `${start.clock} ${start.half}–${end.clock} ${end.half}`;
  return meeting.days ? `${meeting.days} ${times}` : times;
}

/** The room number, or null when Course Explorer only says "ARR" (arranged with the instructor). */
const realRoom = (room: string | null) => (room && !/^arr$/i.test(room.trim()) ? room : null);

/** "EDE · Discussion/Recitation · TR 10:00–10:50 AM · Armory 144", for choosing a section. */
export function sectionSummary(section: CatalogSection): string {
  const meetings = section.meetings.map((meeting) =>
    [meeting.type, describeSchedule(meeting), meeting.building && [meeting.building, realRoom(meeting.room)].filter(Boolean).join(" ")].filter(Boolean).join(" · "),
  );
  return [section.section, ...meetings].join(" · ");
}

/** A class ready to add: its name, its building on the map, and its schedule. */
export interface NewClass {
  name: string;
  building: Pick<CampusBuilding, "name" | "latitude" | "longitude">;
  schedule: ClassSchedule;
}

/**
 * The classes to add for a chosen section: one per meeting with a building on the map (a lecture and a
 * lab in different buildings are two walks), and a reason for any meeting left out.
 */
export function sectionToClasses(choice: {
  semester: string;
  subject: string;
  number: string;
  course: CatalogCourse;
  section: CatalogSection;
  buildings: CourseBuildings;
  /** When the class begins and ends, from a pasted Self-Service schedule. */
  dates?: { startDate?: string; endDate?: string };
}): { classes: NewClass[]; skipped: string[] } {
  const label = `${choice.subject} ${choice.number}`;
  const classes: NewClass[] = [];
  const skipped = new Set<string>();
  for (const meeting of choice.section.meetings) {
    if (!meeting.building) {
      skipped.add(`${label} ${choice.section.section} meets online or has no set place, so it isn't on the map.`);
      continue;
    }
    const building = choice.buildings[meeting.building];
    if (!building) {
      skipped.add(`${label} ${choice.section.section} meets in ${meeting.building}, which isn't on the map yet. Add it with Pick a building instead.`);
      continue;
    }
    classes.push({
      name: label,
      building,
      schedule: {
        title: choice.course.title,
        section: choice.section.section,
        crn: choice.section.crn,
        type: meeting.type,
        days: meeting.days,
        start: meeting.start,
        end: meeting.end,
        room: realRoom(meeting.room),
        semester: choice.semester,
        ...(choice.dates?.startDate ? { startDate: choice.dates.startDate } : {}),
        ...(choice.dates?.endDate ? { endDate: choice.dates.endDate } : {}),
      },
    });
  }
  return { classes, skipped: [...skipped] };
}

export interface Semester {
  /** The data folder, e.g. "2026-fall". */
  id: string;
  /** e.g. "Fall 2026". */
  label: string;
}

/** Reads the downloaded Course Explorer files as they're needed, each only once. */
export interface CourseCatalog {
  semesters(): Promise<Semester[]>;
  subjects(semesterId: string): Promise<{ id: string; name: string }[]>;
  course(semesterId: string, subject: string, number: string): Promise<CatalogCourse | null>;
  /** The course a CRN belongs to, or null when no class has that CRN. */
  courseForCrn(semesterId: string, crn: string): Promise<{ subject: string; number: string } | null>;
  buildings(semesterId: string): Promise<CourseBuildings>;
}

export function createCourseCatalog(loadFile: (fileName: string) => Promise<unknown>): CourseCatalog {
  const loaded = new Map<string, Promise<unknown>>();
  const load = <T>(fileName: string): Promise<T | null> => {
    if (!loaded.has(fileName)) {
      // A subject with no file (none of its courses are offered) is the same as no courses.
      loaded.set(
        fileName,
        loadFile(fileName).catch(() => null),
      );
    }
    return loaded.get(fileName) as Promise<T | null>;
  };
  return {
    semesters: async () => (await load<{ semesters: Semester[] }>("courses/semesters.json"))?.semesters ?? [],
    subjects: async (semesterId) => (await load<{ subjects: { id: string; name: string }[] }>(`courses/${semesterId}/index.json`))?.subjects ?? [],
    async course(semesterId, subject, number) {
      const file = await load<{ courses: Record<string, CatalogCourse> }>(`courses/${semesterId}/${subject}.json`);
      return file?.courses[number] ?? null;
    },
    async courseForCrn(semesterId, crn) {
      const course = (await load<{ crns: Record<string, string> }>(`courses/${semesterId}/crns.json`))?.crns[crn];
      if (!course) {
        return null;
      }
      const [subject, number] = course.split(" ");
      return { subject, number };
    },
    buildings: async (semesterId) => (await load<{ buildings: CourseBuildings }>(`courses/${semesterId}/buildings.json`))?.buildings ?? {},
  };
}
