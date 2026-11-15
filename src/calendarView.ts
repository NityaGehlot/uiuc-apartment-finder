import type { CalendarEvent } from "./icsCalendar.ts";
import { type CampusClass, classPlace } from "./myClasses.ts";

/**
 * The pieces of a Google Calendar-style view: Sunday-to-Saturday weeks, a month's weeks, each course's
 * color, and the person's classes as repeating calendar events.
 */
const DAY_MS = 86_400_000;
const noon = (date: string) => Date.parse(`${date}T12:00:00Z`);
export const addDays = (date: string, days: number) => new Date(noon(date) + days * DAY_MS).toISOString().slice(0, 10);
const weekday = (date: string) => new Date(noon(date)).getUTCDay();
const monthName = (date: string, style: "long" | "short") => new Date(noon(date)).toLocaleDateString("en-US", { month: style, timeZone: "UTC" });

/** The Sunday a week starts on, like Google Calendar in the US. */
export function sundayOf(date: string): string {
  return addDays(date, -weekday(date));
}

/** "November 2026", or "Sep – Oct 2026" / "Dec 2026 – Jan 2027" for a week across two months. */
export function weekTitle(sunday: string): string {
  const saturday = addDays(sunday, 6);
  if (sunday.slice(0, 7) === saturday.slice(0, 7)) {
    return monthTitle(sunday.slice(0, 7));
  }
  const [startYear, endYear] = [sunday.slice(0, 4), saturday.slice(0, 4)];
  return startYear === endYear
    ? `${monthName(sunday, "short")} – ${monthName(saturday, "short")} ${endYear}`
    : `${monthName(sunday, "short")} ${startYear} – ${monthName(saturday, "short")} ${endYear}`;
}

/** "2026-11" → "November 2026". */
export function monthTitle(month: string): string {
  return `${monthName(`${month}-01`, "long")} ${month.slice(0, 4)}`;
}

/** "2026-11" → "2026-12", or back a month with -1. */
export function addMonths(month: string, count: number): string {
  const [year, number] = month.split("-").map(Number);
  const index = year * 12 + number - 1 + count;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** The weeks a month view shows: from the Sunday on or before the 1st to the Saturday on or after the last day. */
export function monthWeeks(month: string): string[][] {
  const weeks: string[][] = [];
  for (let sunday = sundayOf(`${month}-01`); sunday.slice(0, 7) <= month; sunday = addDays(sunday, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, index) => addDays(sunday, index)));
  }
  return weeks;
}

/** "MATH 231 Midterm 5" → "MATH 231", so a course's exams share its color; other events keep their name. */
export function courseKey(title: string): string {
  const course = /^([A-Za-z]{2,4})\s*(\d{3}[A-Za-z]?)\b/.exec(title.trim());
  return course ? `${course[1].toUpperCase()} ${course[2].toUpperCase()}` : title.trim();
}

/** Google Calendar's colors, darkened where needed so white text stays readable. */
const COURSE_COLORS = ["#d50000", "#8e24aa", "#0b8043", "#e8590c", "#3f51b5", "#ad1457", "#00838f", "#7cb342", "#6d4c41", "#039be5", "#b7791f", "#5e35b1", "#616161"];

/** A color for each course (or other event name), the same every week. */
export function courseColor(title: string): string {
  let hash = 0;
  for (const character of courseKey(title)) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  return COURSE_COLORS[hash % COURSE_COLORS.length];
}

const DAY_CODES: Record<string, string> = { U: "SU", M: "MO", T: "TU", W: "WE", R: "TH", F: "FR", S: "SA" };
/** Before any semester in the app: classes with no known dates repeat from here on. */
const LONG_AGO = "2000-01-02";

/** The person's classes with set days and times, as events repeating weekly between their dates (when known). */
export function classesToEvents(classes: CampusClass[]): CalendarEvent[] {
  return classes.flatMap((campusClass): CalendarEvent[] => {
    const schedule = campusClass.schedule;
    if (!schedule?.days || !schedule.start || !schedule.end) {
      return [];
    }
    // The first day the class actually meets on or after its start date.
    let first = schedule.startDate ?? LONG_AGO;
    while (!schedule.days.split("").some((day) => DAY_CODES[day] === ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][weekday(first)])) {
      first = addDays(first, 1);
    }
    return [
      {
        uid: `class:${campusClass.id}`,
        title: campusClass.name,
        location: classPlace(campusClass.buildingName, schedule.room),
        start: `${first}T${schedule.start}`,
        end: `${first}T${schedule.end}`,
        allDay: false,
        repeat: {
          freq: "WEEKLY",
          interval: 1,
          days: schedule.days.split("").map((day) => DAY_CODES[day]),
          ...(schedule.endDate ? { until: `${schedule.endDate}T23:59` } : {}),
        },
        skipped: [],
      },
    ];
  });
}

/** Classes with no set days or times (online, arranged, or added by building), for a line under the calendar. */
export function unscheduledClasses(classes: CampusClass[]): string[] {
  return classes.filter((campusClass) => !campusClass.schedule?.days || !campusClass.schedule.start).map((campusClass) => `${campusClass.name} · ${campusClass.schedule ? campusClass.schedule.type : campusClass.buildingName}`);
}
