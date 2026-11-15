import { describeSchedule } from "./courseCatalog.ts";
import { type CalendarEvent, eventsInWeek, mondayOf, parseIcs, type Week } from "./icsCalendar.ts";
import { type CampusClass, classPlace } from "./myClasses.ts";

/**
 * The week calendar at the bottom of My Classes: each class meeting as a block on its days, at its
 * times, like a calendar app's week view. Clicking a block finds that class on the map.
 */
export interface CalendarDay {
  /** Course Explorer's letter: M T W R F S U. */
  key: string;
  label: string;
}

export interface CalendarBlock {
  classId: string;
  day: string;
  /** Minutes after midnight. */
  start: number;
  end: number;
  /** "MATH 231". */
  title: string;
  /** "10:00–10:50 AM". */
  time: string;
  /** "Discussion/Recitation · Armory, Room 144". */
  detail: string;
  /** Classes that overlap sit side by side: this one's column, out of how many. */
  lane: number;
  lanes: number;
}

export interface WeekLayout {
  days: CalendarDay[];
  firstHour: number;
  lastHour: number;
  blocks: CalendarBlock[];
  /** Classes with no set days or times (online, arranged, or added by building), for a line under the calendar. */
  unscheduled: string[];
}

const ALL_DAYS: CalendarDay[] = [
  { key: "M", label: "Mon" },
  { key: "T", label: "Tue" },
  { key: "W", label: "Wed" },
  { key: "R", label: "Thu" },
  { key: "F", label: "Fri" },
  { key: "S", label: "Sat" },
  { key: "U", label: "Sun" },
];
const WEEKEND = new Set(["S", "U"]);
/** The hours shown before any classes are added. */
const DEFAULT_HOURS = { firstHour: 8, lastHour: 17 };

const minutes = (time: string) => {
  const [hours, mins] = time.split(":").map(Number);
  return hours * 60 + mins;
};

/** Gives overlapping blocks on one day their own columns, the way a calendar app does. */
function assignLanes(dayBlocks: CalendarBlock[]): void {
  const sorted = [...dayBlocks].sort((a, b) => a.start - b.start || a.end - b.end);
  let group: CalendarBlock[] = [];
  let laneEnds: number[] = [];
  let groupEnd = -1;
  const finish = () => {
    for (const block of group) {
      block.lanes = laneEnds.length;
    }
  };
  for (const block of sorted) {
    if (block.start >= groupEnd) {
      finish();
      group = [];
      laneEnds = [];
    }
    const lane = laneEnds.findIndex((end) => end <= block.start);
    block.lane = lane === -1 ? laneEnds.length : lane;
    laneEnds[block.lane] = block.end;
    group.push(block);
    groupEnd = Math.max(groupEnd, block.end);
  }
  finish();
}

export function weekLayout(classes: CampusClass[]): WeekLayout {
  const blocks: CalendarBlock[] = [];
  const unscheduled: string[] = [];
  for (const campusClass of classes) {
    const schedule = campusClass.schedule;
    if (!schedule?.days || !schedule.start || !schedule.end) {
      unscheduled.push(`${campusClass.name} · ${schedule ? schedule.type : campusClass.buildingName}`);
      continue;
    }
    for (const day of schedule.days) {
      blocks.push({
        classId: campusClass.id,
        day,
        start: minutes(schedule.start),
        end: minutes(schedule.end),
        title: campusClass.name,
        time: describeSchedule({ days: "", start: schedule.start, end: schedule.end }),
        detail: `${schedule.type} · ${classPlace(campusClass.buildingName, schedule.room)}`,
        lane: 0,
        lanes: 1,
      });
    }
  }
  for (const day of ALL_DAYS) {
    assignLanes(blocks.filter((block) => block.day === day.key));
  }
  const used = new Set(blocks.map((block) => block.day));
  return {
    days: ALL_DAYS.filter((day) => !WEEKEND.has(day.key) || used.has(day.key)),
    ...(blocks.length
      ? { firstHour: Math.floor(Math.min(...blocks.map((block) => block.start)) / 60), lastHour: Math.ceil(Math.max(...blocks.map((block) => block.end)) / 60) }
      : DEFAULT_HOURS),
    blocks,
    unscheduled,
  };
}

/** "8 AM", "12 PM", "1 PM". */
function hourLabel(hour: number): string {
  const half = hour < 12 || hour === 24 ? "AM" : "PM";
  return `${hour % 12 || 12} ${half}`;
}

/** The part of the browser's saved settings the calendar uses, so tests can hand it a stand-in. */
type SettingsStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** An imported calendar, kept in this browser only (it has personal events). */
interface ImportedCalendar {
  fileName: string;
  events: CalendarEvent[];
}

const STORAGE_KEY = "importedCalendar.v1";

/** "13:00" → "1:00 PM" style, through the class schedule's own wording. */
const timeRange = (start: string, end: string) => describeSchedule({ days: "", start, end: end === "24:00" ? "23:59" : end });

/** "Sep 21 – 27, 2026", or "Sep 28 – Oct 4, 2026" across months. */
function rangeLabel(monday: string): string {
  const sunday = new Date(Date.parse(`${monday}T12:00:00Z`) + 6 * 86_400_000);
  const first = new Date(`${monday}T12:00:00Z`);
  const month = (date: Date) => date.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
  const year = sunday.getUTCFullYear();
  return first.getUTCMonth() === sunday.getUTCMonth()
    ? `${month(first)} ${first.getUTCDate()} – ${sunday.getUTCDate()}, ${year}`
    : `${month(first)} ${first.getUTCDate()} – ${month(sunday)} ${sunday.getUTCDate()}, ${year}`;
}

const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** Today in Champaign, "2026-11-16". */
function champaignToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date());
}

/** An imported week laid out like the class week: blocks on their days and hours, plus the all-day events. */
function importedLayout(calendar: ImportedCalendar, monday: string, classes: CampusClass[]): WeekLayout & { allDay: Week["allDay"]; dates: string[] } {
  const week = eventsInWeek(calendar.events, monday);
  const dates = ALL_DAYS.map((_, index) => addDays(monday, index));
  const dayKey = (date: string) => ALL_DAYS[dates.indexOf(date)].key;
  const blocks: CalendarBlock[] = week.timed.map((event) => ({
    // An event named like one of the person's classes finds that class on the map.
    classId: classes.find((campusClass) => campusClass.name.toLowerCase() === event.title.toLowerCase())?.id ?? "",
    day: dayKey(event.date),
    start: minutes(event.start),
    end: minutes(event.end),
    title: event.title,
    time: timeRange(event.start, event.end),
    detail: event.location,
    lane: 0,
    lanes: 1,
  }));
  for (const day of ALL_DAYS) {
    assignLanes(blocks.filter((block) => block.day === day.key));
  }
  const used = new Set([...blocks.map((block) => block.day), ...week.allDay.map((event) => dayKey(event.date))]);
  return {
    days: ALL_DAYS.filter((day) => !WEEKEND.has(day.key) || used.has(day.key)),
    ...(blocks.length
      ? { firstHour: Math.floor(Math.min(...blocks.map((block) => block.start)) / 60), lastHour: Math.ceil(Math.max(...blocks.map((block) => block.end)) / 60) }
      : DEFAULT_HOURS),
    blocks,
    unscheduled: [],
    allDay: week.allDay,
    dates,
  };
}

export interface WeekCalendarOptions {
  storage?: SettingsStorage;
  /** Today's date, "2026-11-16"; a stand-in in tests. */
  today?: () => string;
}

/**
 * "Your week": the person's classes as a week, or, once they import their Google Calendar, their real
 * calendar a week at a time.
 */
export function setUpWeekCalendar(root: HTMLElement, onPick: (classId: string) => void, options: WeekCalendarOptions = {}): { show(classes: CampusClass[]): void } {
  const storage = options.storage ?? localStorage;
  const today = options.today ?? champaignToday;
  root.classList.add("week");
  root.innerHTML = `
    <div class="week__toolbar">
      <div class="week__nav" hidden>
        <button type="button" class="secondary-button week__previous" aria-label="Previous week">←</button>
        <span class="week__range"></span>
        <button type="button" class="secondary-button week__next" aria-label="Next week">→</button>
        <button type="button" class="secondary-button week__this-week">This week</button>
      </div>
      <label class="secondary-button week__import">Import Google Calendar (.ics)<input type="file" accept=".ics,text/calendar" hidden /></label>
      <button type="button" class="link-button week__remove" hidden>Remove imported calendar</button>
    </div>
    <p class="hint week__import-help">In Google Calendar, go to Settings → Import & export → Export, open the downloaded .zip, and choose the .ics file inside.</p>
    <p class="week__status" role="status" aria-live="polite"></p>
    <div class="week__body"></div>`;
  const nav = root.querySelector<HTMLElement>(".week__nav")!;
  const fileInput = root.querySelector<HTMLInputElement>('input[type="file"]')!;
  const removeButton = root.querySelector<HTMLButtonElement>(".week__remove")!;
  const help = root.querySelector<HTMLElement>(".week__import-help")!;
  const status = root.querySelector<HTMLElement>(".week__status")!;
  const body = root.querySelector<HTMLElement>(".week__body")!;

  let classes: CampusClass[] = [];
  let imported: ImportedCalendar | null = null;
  try {
    imported = JSON.parse(storage.getItem(STORAGE_KEY) ?? "null") as ImportedCalendar | null;
  } catch {
    imported = null; // Unreadable or blocked: show the class calendar.
  }
  let monday = mondayOf(today());

  function render(): void {
    nav.hidden = !imported;
    removeButton.hidden = !imported;
    help.hidden = Boolean(imported);
    if (imported) {
      status.textContent = `Showing your Google Calendar (${imported.fileName}). It's kept in this browser only.`;
      root.querySelector(".week__range")!.textContent = rangeLabel(monday);
      const layout = importedLayout(imported, monday, classes);
      body.replaceChildren(drawGrid(layout, layout.dates, layout.allDay));
      return;
    }
    const layout = weekLayout(classes);
    const parts: HTMLElement[] = [];
    if (classes.length === 0) {
      const empty = document.createElement("p");
      empty.className = "week__empty";
      empty.textContent = "Your week will show here once you add classes.";
      parts.push(empty);
    }
    parts.push(drawGrid(layout, null, []));
    if (layout.unscheduled.length) {
      const note = document.createElement("p");
      note.className = "week__unscheduled";
      note.textContent = `No set time: ${layout.unscheduled.join("; ")}`;
      parts.push(note);
    }
    body.replaceChildren(...parts);
  }

  function drawGrid(layout: WeekLayout, dates: string[] | null, allDay: Week["allDay"]): HTMLElement {
    const span = (layout.lastHour - layout.firstHour) * 60;
    const wrapper = document.createElement("div");
    if (allDay.length) {
      const row = document.createElement("p");
      row.className = "week__all-day";
      row.textContent = `All day: ${allDay.map((event) => `${new Date(`${event.date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" })} ${event.title}`).join("; ")}`;
      wrapper.append(row);
    }
    const grid = document.createElement("div");
    grid.className = "week__grid";
    grid.style.setProperty("--days", String(layout.days.length));
    grid.style.setProperty("--hours", String(layout.lastHour - layout.firstHour));
    const corner = document.createElement("div");
    corner.className = "week__corner";
    grid.append(corner);
    for (const day of layout.days) {
      const name = document.createElement("div");
      name.className = "week__day-name";
      // "Mon 21" for a real week; just "Mon" for the class week, which repeats.
      name.textContent = dates ? `${day.label} ${Number(dates[ALL_DAYS.indexOf(day)].slice(8))}` : day.label;
      grid.append(name);
    }
    const hours = document.createElement("div");
    hours.className = "week__hours";
    for (let hour = layout.firstHour; hour < layout.lastHour; hour++) {
      const label = document.createElement("div");
      label.className = "week__hour";
      label.textContent = hourLabel(hour);
      hours.append(label);
    }
    grid.append(hours);
    for (const day of layout.days) {
      const column = document.createElement("div");
      column.className = "week__column";
      for (const block of layout.blocks.filter((each) => each.day === day.key)) {
        column.append(drawBlock(block, layout.firstHour, span));
      }
      grid.append(column);
    }
    wrapper.append(grid);
    return wrapper;
  }

  function drawBlock(block: CalendarBlock, firstHour: number, span: number): HTMLElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = block.classId ? "week__block" : "week__block week__block--event";
    button.title = [block.title, block.time, block.detail].filter(Boolean).join(" · ") + (block.classId ? ". Click to find it on the map." : "");
    button.style.top = `${((block.start - firstHour * 60) / span) * 100}%`;
    button.style.height = `${((block.end - block.start) / span) * 100}%`;
    button.style.left = `${(block.lane / block.lanes) * 100}%`;
    button.style.width = `${100 / block.lanes}%`;
    const title = document.createElement("strong");
    title.textContent = block.title;
    const time = document.createElement("span");
    time.textContent = block.time;
    button.append(title, time);
    if (block.detail) {
      const detail = document.createElement("span");
      detail.textContent = block.detail;
      button.append(detail);
    }
    if (block.classId) {
      button.addEventListener("click", () => onPick(block.classId));
    }
    return button;
  }

  fileInput.addEventListener("change", async () => {
    const files = [...(fileInput.files ?? [])];
    if (files.length === 0) {
      return;
    }
    const texts = await Promise.all(files.map((file) => file.text()));
    const events = texts.flatMap((text) => parseIcs(text));
    const fileName = files.map((file) => file.name).join(", ");
    fileInput.value = "";
    if (events.length === 0) {
      status.textContent = `Couldn't find any events in ${fileName}. In Google Calendar, export your calendar and choose the .ics file inside the download.`;
      return;
    }
    imported = { fileName, events };
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(imported));
    } catch {
      // Too big or blocked: it still shows until the page reloads.
    }
    monday = mondayOf(today());
    render();
  });
  root.querySelector(".week__previous")!.addEventListener("click", () => {
    monday = addDays(monday, -7);
    render();
  });
  root.querySelector(".week__next")!.addEventListener("click", () => {
    monday = addDays(monday, 7);
    render();
  });
  root.querySelector(".week__this-week")!.addEventListener("click", () => {
    monday = mondayOf(today());
    render();
  });
  removeButton.addEventListener("click", () => {
    imported = null;
    try {
      storage.removeItem(STORAGE_KEY);
    } catch {
      // Nothing saved to remove.
    }
    status.textContent = "";
    render();
  });

  return {
    show(latest) {
      classes = latest;
      render();
    },
  };
}
