/**
 * Reading a calendar exported from Google Calendar (an .ics file, Settings → Import & export → Export)
 * and working out which events happen in a given week, including repeating ones like classes. Times
 * are kept as Champaign wall-clock time ("2026-09-15T13:00"), since that's how a week view shows them.
 */
export interface CalendarEvent {
  uid: string;
  title: string;
  location: string;
  /** Champaign time, "2026-09-15T13:00"; all-day events start at 00:00 and end at 00:00 the day after. */
  start: string;
  end: string;
  allDay: boolean;
  repeat?: {
    freq: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
    interval: number;
    /** For weekly events: MO, TU, … */
    days: string[];
    /** The last time it can happen, in Champaign time. */
    until?: string;
    count?: number;
  };
  /** Single meetings removed from a repeating event, by their usual start. */
  skipped: string[];
  /** For a single meeting changed on its own: the usual start it replaces. */
  replaces?: string;
}

export interface WeekEvent {
  /** "2026-09-22". */
  date: string;
  /** "13:00"; a part that runs to midnight ends at "24:00". */
  start: string;
  end: string;
  title: string;
  location: string;
}

export interface Week {
  timed: WeekEvent[];
  allDay: { date: string; title: string; location: string }[];
}

const CHAMPAIGN = "America/Chicago";
const DAY_CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

// Plain date-and-time values ("2026-09-15T13:00") worked on as if in UTC, so no computer's own time
// zone can shift them.
const toMs = (local: string) => Date.parse(`${local.length === 10 ? `${local}T00:00` : local}:00Z`);
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 16);
const dateOf = (local: string) => local.slice(0, 10);
const addDays = (date: string, days: number) => fromMs(toMs(date) + days * DAY).slice(0, 10);
const weekdayOf = (date: string) => new Date(toMs(date)).getUTCDay();

/** The wall-clock time in a time zone at a moment, "2026-09-15T14:00". */
function wallTime(utcMs: number, zone: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(utcMs))
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** A time written in some zone, in Champaign time. */
function inChampaign(local: string, zone: string): string {
  if (zone === CHAMPAIGN) {
    return local;
  }
  let guess = toMs(local);
  try {
    // The zone's offset at that moment: how far its wall clock is from UTC.
    guess -= toMs(wallTime(guess, zone)) - guess;
  } catch {
    // An unknown zone name: read the time as Champaign's.
    return local;
  }
  return wallTime(guess, CHAMPAIGN);
}

/** "20260915T130000" (+ "Z" for UTC, or a TZID) or "20260915" → Champaign time. */
function readTime(value: string, params: Record<string, string>): { local: string; allDay: boolean } {
  const date = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
  if (params.VALUE === "DATE" || value.length === 8) {
    return { local: `${date}T00:00`, allDay: true };
  }
  const local = `${date}T${value.slice(9, 11)}:${value.slice(11, 13)}`;
  return { local: inChampaign(local, value.endsWith("Z") ? "UTC" : (params.TZID ?? CHAMPAIGN)), allDay: false };
}

/** "Siebel Center\, Urbana" → "Siebel Center, Urbana". */
const unescape = (text: string) => text.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();

/** The events in an .ics file; canceled ones are left out. */
export function parseIcs(text: string): CalendarEvent[] {
  // Long lines continue on the next line after a space or tab.
  const lines = text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const events: CalendarEvent[] = [];
  let fields: { name: string; params: Record<string, string>; value: string }[] | null = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      fields = [];
    } else if (line === "END:VEVENT" && fields) {
      const event = toEvent(fields);
      if (event) {
        events.push(event);
      }
      fields = null;
    } else if (fields && !line.startsWith("BEGIN:") && !line.startsWith("END:")) {
      const colon = line.indexOf(":");
      const [name, ...paramParts] = line.slice(0, colon).split(";");
      const params = Object.fromEntries(paramParts.map((part) => part.split("=") as [string, string]));
      fields.push({ name: name.toUpperCase(), params, value: line.slice(colon + 1) });
    }
  }
  return events;
}

function toEvent(fields: { name: string; params: Record<string, string>; value: string }[]): CalendarEvent | null {
  const field = (name: string) => fields.find((each) => each.name === name);
  const startField = field("DTSTART");
  if (!startField || field("STATUS")?.value === "CANCELLED") {
    return null;
  }
  const start = readTime(startField.value, startField.params);
  const endField = field("DTEND");
  const end = endField ? readTime(endField.value, endField.params).local : start.allDay ? fromMs(toMs(start.local) + DAY) : start.local;
  const rule = field("RRULE")?.value;
  const replaces = field("RECURRENCE-ID");
  return {
    uid: field("UID")?.value ?? "",
    title: unescape(field("SUMMARY")?.value ?? "(No title)"),
    location: unescape(field("LOCATION")?.value ?? ""),
    start: start.local,
    end,
    allDay: start.allDay,
    ...(rule ? { repeat: readRule(rule) } : {}),
    skipped: fields
      .filter((each) => each.name === "EXDATE")
      .flatMap((each) => each.value.split(",").map((value) => readTime(value, each.params).local)),
    ...(replaces ? { replaces: readTime(replaces.value, replaces.params).local } : {}),
  };
}

function readRule(rule: string): CalendarEvent["repeat"] {
  const parts = Object.fromEntries(rule.split(";").map((part) => part.split("=") as [string, string]));
  const freq = (["DAILY", "WEEKLY", "MONTHLY", "YEARLY"] as const).find((each) => each === parts.FREQ) ?? "WEEKLY";
  return {
    freq,
    interval: Number(parts.INTERVAL) || 1,
    days: parts.BYDAY ? parts.BYDAY.split(",").map((day) => day.slice(-2)) : [],
    ...(parts.UNTIL ? { until: readTime(parts.UNTIL, {}).local } : {}),
    ...(parts.COUNT ? { count: Number(parts.COUNT) } : {}),
  };
}

/** The Monday of the week a date is in, "2026-09-21". */
export function mondayOf(date: string): string {
  return addDays(date, -((weekdayOf(date) + 6) % 7));
}

/** Whether a repeating event happens on a date (ignoring its end date and count). */
function repeatsOn(event: CalendarEvent, date: string): boolean {
  const repeat = event.repeat!;
  const first = dateOf(event.start);
  const daysSince = Math.round((toMs(date) - toMs(first)) / DAY);
  switch (repeat.freq) {
    case "DAILY":
      return daysSince % repeat.interval === 0;
    case "WEEKLY": {
      const days = repeat.days.length ? repeat.days : [DAY_CODES[weekdayOf(first)]];
      const weeksSince = Math.round((toMs(mondayOf(date)) - toMs(mondayOf(first))) / (7 * DAY));
      return days.includes(DAY_CODES[weekdayOf(date)]) && weeksSince % repeat.interval === 0;
    }
    case "MONTHLY": {
      const months = (Number(date.slice(0, 4)) - Number(first.slice(0, 4))) * 12 + Number(date.slice(5, 7)) - Number(first.slice(5, 7));
      return date.slice(8, 10) === first.slice(8, 10) && months % repeat.interval === 0;
    }
    case "YEARLY":
      return date.slice(5) === first.slice(5) && (Number(date.slice(0, 4)) - Number(first.slice(0, 4))) % repeat.interval === 0;
  }
}

/** Every start of an event up to a date: once, or each time it repeats until its end date or count. */
function startsUpTo(event: CalendarEvent, lastDate: string): string[] {
  if (!event.repeat) {
    return [event.start];
  }
  const time = event.start.slice(11);
  const starts: string[] = [];
  let count = 0;
  for (let date = dateOf(event.start); date <= lastDate; date = addDays(date, 1)) {
    if (!repeatsOn(event, date)) {
      continue;
    }
    const start = `${date}T${time}`;
    if ((event.repeat.until && start > event.repeat.until) || (event.repeat.count && count >= event.repeat.count)) {
      break;
    }
    count++;
    if (!event.skipped.includes(start)) {
      starts.push(start);
    }
  }
  return starts;
}

/** What happens in the week starting on a date: timed events by day (split at midnight), and all-day ones. */
export function eventsInWeek(events: CalendarEvent[], firstDay: string): Week {
  return eventsBetween(events, firstDay, addDays(firstDay, 6));
}

/** What happens from one date to another (both included), e.g. a month for the month view. */
export function eventsBetween(events: CalendarEvent[], monday: string, sunday: string): Week {
  // A meeting changed on its own replaces its usual one.
  const replaced = new Set(events.filter((event) => event.replaces).map((event) => `${event.uid}|${event.replaces}`));
  const week: Week = { timed: [], allDay: [] };
  for (const event of events) {
    const length = toMs(event.end) - toMs(event.start);
    for (const start of startsUpTo(event, sunday)) {
      if (!event.replaces && replaced.has(`${event.uid}|${start}`)) {
        continue;
      }
      const end = fromMs(toMs(start) + length);
      if (event.allDay) {
        for (let date = dateOf(start); date < dateOf(end); date = addDays(date, 1)) {
          if (date >= monday && date <= sunday) {
            week.allDay.push({ date, title: event.title, location: event.location });
          }
        }
        continue;
      }
      // One piece per day, so a late event that runs past midnight shows on both days.
      for (let date = dateOf(start); date <= dateOf(end); date = addDays(date, 1)) {
        const pieceStart = date === dateOf(start) ? start.slice(11) : "00:00";
        const pieceEnd = date === dateOf(end) ? end.slice(11) : "24:00";
        if (date >= monday && date <= sunday && pieceStart < pieceEnd) {
          week.timed.push({ date, start: pieceStart, end: pieceEnd, title: event.title, location: event.location });
        }
      }
    }
  }
  week.timed.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
  week.allDay.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  return week;
}
