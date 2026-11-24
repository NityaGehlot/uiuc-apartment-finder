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
