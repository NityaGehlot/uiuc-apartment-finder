import { type LatLng, estimatedWalkingMinutes } from "./distance.ts";

/**
 * Bus trips from MTD's published schedule (public/data/bus-schedule.json, made by
 * `npm run fetch-bus-schedule`), since MTD's own trip planner doesn't work. Only direct buses: walk to a
 * stop, ride one bus, walk to class.
 */
export interface BusSchedule {
  /** The first and last days the schedule covers, "2026-08-09". */
  feedStart: string;
  feedEnd: string;
  stops: [name: string, latitude: number, longitude: number][];
  /** "22 Illini" and its color on MTD's maps. */
  routes: [name: string, color: string][];
  /** For each service (a set of days buses run), the days it runs, counted from feedStart. */
  services: number[][];
  /** Each bus's path along the streets, as [longitude, latitude] points. */
  shapes: [number, number][][];
  patterns: BusPattern[];
}

/** Trips on one route that stop at the same stops with the same timing. */
export interface BusPattern {
  route: number;
  headsign: string;
  stops: number[];
  /** Minutes after leaving the first stop that the bus leaves each stop. */
  offsets: number[];
  shape: number;
  /** Where each stop sits on the shape. */
  shapeAt: number[];
  /** [minutes after midnight it leaves the first stop, service]. */
  trips: [number, number][];
}

/** One way to ride from an apartment to a class building, in whole minutes. */
export interface BusOption {
  pattern: BusPattern;
  board: number;
  alight: number;
  routeName: string;
  boardStop: string;
  alightStop: string;
  walkTo: number;
  ride: number;
  walkFrom: number;
  minutes: number;
}

/** A bus on a given day: when to leave home, when it leaves the stop, and when you reach class. */
export interface BusDeparture {
  option: BusOption;
  leaveAt: number;
  departAt: number;
  arriveAt: number;
}

/** The farthest anyone is asked to walk to or from a stop. */
export const MAX_WALK_TO_STOP_MINUTES = 10;
/** A bus that gets you to class more than this early isn't worth suggesting. */
const MAX_MINUTES_EARLY = 60;

const stopPlace = (schedule: BusSchedule, stop: number): LatLng => ({ latitude: schedule.stops[stop][1], longitude: schedule.stops[stop][2] });

/** Walking minutes to every stop within `maxWalk` minutes of a place. */
function stopsNear(schedule: BusSchedule, place: LatLng, maxWalk: number): Map<number, number> {
  const near = new Map<number, number>();
  schedule.stops.forEach((_stop, index) => {
    const minutes = estimatedWalkingMinutes(place, stopPlace(schedule, index));
    if (minutes <= maxWalk) {
      near.set(index, minutes);
    }
  });
  return near;
}

/**
 * The quickest way to ride each route pattern between the two places, fastest first, using stops
 * within `maxWalk` minutes on foot of each; empty when none goes there.
 */
export function busOptions(schedule: BusSchedule, from: LatLng, to: LatLng, maxWalk = MAX_WALK_TO_STOP_MINUTES): BusOption[] {
  const nearFrom = stopsNear(schedule, from, maxWalk);
  const nearTo = stopsNear(schedule, to, maxWalk);
  const options: BusOption[] = [];
  for (const pattern of schedule.patterns) {
    let best: BusOption | null = null;
    pattern.stops.forEach((boardStop, board) => {
      const walkTo = nearFrom.get(boardStop);
      if (walkTo === undefined) {
        return;
      }
      for (let alight = board + 1; alight < pattern.stops.length; alight += 1) {
        const walkFrom = nearTo.get(pattern.stops[alight]);
        if (walkFrom === undefined) {
          continue;
        }
        const ride = pattern.offsets[alight] - pattern.offsets[board];
        const minutes = walkTo + ride + walkFrom;
        if (!best || minutes < best.minutes) {
          best = {
            pattern,
            board,
            alight,
            routeName: schedule.routes[pattern.route][0],
            boardStop: schedule.stops[boardStop][0],
            alightStop: schedule.stops[pattern.stops[alight]][0],
            walkTo,
            ride,
            walkFrom,
            minutes,
          };
        }
      }
    });
    if (best) {
      options.push(best);
    }
  }
  return options.sort((a, b) => a.minutes - b.minutes);
}

const DAY_MS = 24 * 60 * 60 * 1000;
const dayNumber = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / DAY_MS;

/** Which day of the saved schedule to read for a class date, and, when that's an estimate, whose schedule it is. */
export interface ScheduleDay {
  date: string;
  estimatedFrom: "spring" | "summer" | "fall" | null;
}

/** "fall" for a date from August on, "spring" through mid-May. */
function semesterOf(date: string): "spring" | "summer" | "fall" {
  const monthAndDay = date.slice(5);
  return monthAndDay >= "08-01" ? "fall" : monthAndDay <= "05-15" ? "spring" : "summer";
}

/** Counting every bus takes a moment, so each schedule's normal days are worked out once. */
const normalDays = new WeakMap<BusSchedule, Map<number, number>>();

/**
 * For each weekday (0 is Sunday), a day with that weekday's usual number of buses, counted from
 * feedStart. Break weeks and holidays run fewer buses, so the most common number is a normal week's.
 */
function normalDayByWeekday(schedule: BusSchedule): Map<number, number> {
  const known = normalDays.get(schedule);
  if (known) {
    return known;
  }
  const busesOn = busesPerDay(schedule);
  const firstWeekday = new Date(dayNumber(schedule.feedStart) * DAY_MS).getUTCDay();
  const daysByCount = new Map<number, Map<number, number[]>>();
  for (const [day, buses] of [...busesOn].sort((a, b) => a[0] - b[0])) {
    const weekday = (firstWeekday + day) % 7;
    const counts = daysByCount.get(weekday) ?? daysByCount.set(weekday, new Map()).get(weekday)!;
    counts.set(buses, [...(counts.get(buses) ?? []), day]);
  }
  const normal = new Map(
    [...daysByCount].map(([weekday, counts]) => {
      const usual = [...counts.values()].reduce((most, days) => (days.length > most.length ? days : most));
      return [weekday, usual[usual.length - 1]] as const;
    }),
  );
  normalDays.set(schedule, normal);
  return normal;
}

/** How many buses run on each day that has any, counted from feedStart. */
export function busesPerDay(schedule: BusSchedule): Map<number, number> {
  const tripsPerService = new Map<number, number>();
  for (const [, service] of schedule.patterns.flatMap((pattern) => pattern.trips)) {
    tripsPerService.set(service, (tripsPerService.get(service) ?? 0) + 1);
  }
  const buses = new Map<number, number>();
  for (const [service, trips] of tripsPerService) {
    for (const day of schedule.services[service] ?? []) {
      buses.set(day, (buses.get(day) ?? 0) + trips);
    }
  }
  return buses;
}

/**
 * The day to look up buses on: the class date itself when the schedule covers it, or else a normal
 * week's same weekday as an estimate. Null when no buses run on that weekday.
 */
export function scheduleDayFor(schedule: BusSchedule, date: string): ScheduleDay | null {
  if (date >= schedule.feedStart && date <= schedule.feedEnd) {
    return { date, estimatedFrom: null };
  }
  const day = normalDayByWeekday(schedule).get(new Date(dayNumber(date) * DAY_MS).getUTCDay());
  if (day === undefined) {
    return null;
  }
  const normalDate = new Date((dayNumber(schedule.feedStart) + day) * DAY_MS).toISOString().slice(0, 10);
  return { date: normalDate, estimatedFrom: semesterOf(normalDate) };
}

/** The latest bus that gets you to class by `arriveBy` (minutes after midnight) on that date, or null. */
export function latestBusFor(schedule: BusSchedule, options: BusOption[], date: string, arriveBy: number): BusDeparture | null {
  const day = dayNumber(date) - dayNumber(schedule.feedStart);
  const running = new Set(schedule.services.flatMap((days, service) => (days.includes(day) ? [service] : [])));
  let best: BusDeparture | null = null;
  for (const option of options) {
    const { pattern, board, alight } = option;
    for (const [start, service] of pattern.trips) {
      if (!running.has(service)) {
        continue;
      }
      const departAt = start + pattern.offsets[board];
      const arriveAt = start + pattern.offsets[alight] + option.walkFrom;
      if (arriveAt > arriveBy || arriveBy - arriveAt > MAX_MINUTES_EARLY) {
        continue;
      }
      const leaveAt = departAt - option.walkTo;
      if (!best || leaveAt > best.leaveAt) {
        best = { option, leaveAt, departAt, arriveAt };
      }
    }
  }
  return best;
}

const DAY_LETTERS = ["U", "M", "T", "W", "R", "F", "S"];
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const isoDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** When a class next meets from now ("MWF" at "09:00"), within its first and last days; null without a set time. */
export function nextMeeting(
  meeting: { days: string; start: string | null; startDate?: string; endDate?: string },
  now: Date,
): { date: string; start: number; day: string } | null {
  if (!meeting.start || !meeting.days) {
    return null;
  }
  const [hours, minutes] = meeting.start.split(":").map(Number);
  const start = hours * 60 + minutes;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  // Two weeks is enough to find the next class day, starting no earlier than the class's first day.
  const first = meeting.startDate && meeting.startDate > isoDate(now) ? new Date(`${meeting.startDate}T12:00`) : now;
  for (let ahead = 0; ahead < 14; ahead += 1) {
    const day = new Date(first.getFullYear(), first.getMonth(), first.getDate() + ahead);
    const date = isoDate(day);
    if (meeting.endDate && date > meeting.endDate) {
      return null;
    }
    const startedToday = date === isoDate(now) && start <= nowMinutes;
    if (meeting.days.includes(DAY_LETTERS[day.getDay()]) && !startedToday) {
      return { date, start, day: DAY_NAMES[day.getDay()] };
    }
  }
  return null;
}

/** "7:58 AM", like the class times elsewhere in the app. */
export function clockTime(minutes: number): string {
  const hours = Math.floor(minutes / 60) % 24;
  return `${hours % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
}
