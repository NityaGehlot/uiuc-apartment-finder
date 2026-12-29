import { type BusSchedule, busesPerDay } from "../src/busPlanner.ts";

/** What to do with the schedule MTD has posted: use it, keep the one we have, or refuse it as broken. */
export interface BusUpdateDecision {
  action: "publish" | "keep" | "reject";
  reason: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** February to April and September to November: the months when classes meet all month. */
const CLASS_MONTHS = new Set([2, 3, 4, 9, 10, 11]);
const MIN_CLASS_DAYS = 30;
/** A new schedule with under half the buses is more likely a broken file than a real cut. */
const MIN_SHARE_OF_BUSES = 0.5;

/** Whether a schedule is for a fall or spring semester, not only summer or a break, when far fewer buses run. */
function coversSemester({ feedStart, feedEnd }: BusSchedule): boolean {
  let classDays = 0;
  for (let day = Date.parse(feedStart); day <= Date.parse(feedEnd); day += DAY_MS) {
    classDays += CLASS_MONTHS.has(new Date(day).getUTCMonth() + 1) ? 1 : 0;
  }
  return classDays >= MIN_CLASS_DAYS;
}

const mostBusesInADay = (schedule: BusSchedule) => [...busesPerDay(schedule).values()].reduce((most, buses) => Math.max(most, buses), 0);
/** Only the schedule itself, without when we saved it. */
const contents = ({ feedStart, feedEnd, stops, routes, services, shapes, patterns }: BusSchedule) =>
  JSON.stringify([feedStart, feedEnd, stops, routes, services, shapes, patterns]);

/** Compares MTD's posted schedule with the one the app uses; `today` is "2026-12-29" in Champaign. */
export function decideBusUpdate(current: BusSchedule, next: BusSchedule, today: string): BusUpdateDecision {
  if (!ISO_DATE.test(next.feedStart ?? "") || !ISO_DATE.test(next.feedEnd ?? "")) {
    return { action: "reject", reason: "MTD's schedule has no dates." };
  }
  const dates = `${next.feedStart} to ${next.feedEnd}`;
  if (contents(current) === contents(next)) {
    return { action: "keep", reason: `MTD still has the same schedule, ${dates}.` };
  }
  if (next.feedEnd < current.feedEnd && next.feedStart <= current.feedStart) {
    return { action: "keep", reason: `MTD's schedule, ${dates}, is older than ours.` };
  }
  if (!coversSemester(next)) {
    return { action: "keep", reason: `MTD's schedule, ${dates}, isn't for a fall or spring semester.` };
  }
  if (next.stops.length === 0 || mostBusesInADay(next) < mostBusesInADay(current) * MIN_SHARE_OF_BUSES) {
    return { action: "reject", reason: `MTD's schedule, ${dates}, is missing most of its buses or stops.` };
  }
  if (next.feedStart > today && today <= current.feedEnd) {
    return { action: "keep", reason: `MTD posted ${dates}; switching after ours ends on ${current.feedEnd}.` };
  }
  return { action: "publish", reason: `Using MTD's schedule for ${dates}.` };
}
