import { addDays, addMonths, classesToEvents, courseColor, monthTitle, monthWeeks, sundayOf, unscheduledClasses, weekTitle } from "./calendarView.ts";
import { type CalendarEvent, eventsBetween, parseIcs, type WeekEvent } from "./icsCalendar.ts";
import type { CampusClass } from "./myClasses.ts";
import { fillIcons } from "./icons.ts";

/**
 * "Your week" on My Classes, organized like Google Calendar: Today and arrows over a Sunday-to-Saturday
 * week or a month, a little month calendar to jump to any week, and a box for importing (or removing)
 * the person's Google Calendar. Until a calendar is imported, it shows their classes repeating weekly.
 */

/** The part of the browser's saved settings the calendar uses, so tests can hand it a stand-in. */
type SettingsStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** An imported Google Calendar, saved privately in the person's account. */
export interface ImportedCalendar {
  fileName: string;
  events: CalendarEvent[];
}

/** Where a signed-in person's imported calendar is kept (src/calendarService.ts, or a stand-in in tests). */
export interface CalendarStore {
  load(): Promise<ImportedCalendar | null>;
  save(calendar: ImportedCalendar): Promise<void>;
  remove(): Promise<void>;
}

export interface WeekCalendarOptions {
  /** Only to move a calendar imported before it was saved in accounts. */
  storage?: SettingsStorage;
  /** Today's date, "2026-11-16"; a stand-in in tests. */
  today?: () => string;
  askToSignIn?: (reason: string) => void;
  /** Hears the imported calendar's events: just imported (true), loaded from the account, or removed (null). */
  onCalendar?: (events: CalendarEvent[] | null, justImported: boolean) => void;
}

/** Where calendars were kept in the browser before they were saved in accounts (2026-11-15). */
const OLD_STORAGE_KEY = "importedCalendar.v1";
/** One-time events that ended longer ago than this are left out, so a big calendar fits in the account. */
const KEEP_PAST_DAYS = 365;
const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
/** The hours shown when a week has nothing in it. */
const DEFAULT_HOURS = { first: 8, last: 17 };
/** Events listed in a month view's day before "+2 more". */
const CHIPS_PER_DAY = 3;

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** "13:30" → "1:30pm", "10:00" → "10am", the way Google Calendar writes times. */
function shortTime(time: string): string {
  const total = minutes(time);
  const hour = Math.floor(total / 60) % 24;
  const mins = total % 60;
  return `${hour % 12 || 12}${mins ? `:${String(mins).padStart(2, "0")}` : ""}${hour < 12 ? "am" : "pm"}`;
}

/** "10 – 10:50am", "11:45am – 12:45pm". */
function timeRange(start: string, end: string): string {
  const [from, to] = [shortTime(start), shortTime(end === "24:00" ? "23:59" : end)];
  return from.slice(-2) === to.slice(-2) ? `${from.slice(0, -2)} – ${to}` : `${from} – ${to}`;
}

/** "8 AM", "12 PM". */
const hourLabel = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;

/** Today in Champaign, "2026-11-16". */
const champaignToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date());

interface Block {
  event: WeekEvent;
  start: number;
  end: number;
  lane: number;
  lanes: number;
}

/** Gives overlapping events on one day their own columns, the way a calendar app does. */
function layOut(dayEvents: WeekEvent[]): Block[] {
  const blocks = dayEvents.map((event) => ({ event, start: minutes(event.start), end: minutes(event.end), lane: 0, lanes: 1 }));
  let group: Block[] = [];
  let laneEnds: number[] = [];
  let groupEnd = -1;
  const finish = () => group.forEach((block) => (block.lanes = laneEnds.length));
  for (const block of [...blocks].sort((a, b) => a.start - b.start || a.end - b.end)) {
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
  return blocks;
}

const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
  const made = document.createElement(tag);
  made.className = className;
  if (text !== undefined) {
    made.textContent = text;
  }
  return made;
};

export function setUpWeekCalendar(
  root: HTMLElement,
  onPick: (classId: string) => void,
  options: WeekCalendarOptions = {},
): {
  show(classes: CampusClass[]): void;
  /** Under the import button, where the classes found in the calendar are listed (src/calendarClassesPanel.ts). */
  classesSlot: HTMLElement;
  /** Signing in loads the calendar saved in the account; null on signing out hides it. */
  useAccount(store: CalendarStore | null): Promise<void>;
} {
  const storage = options.storage ?? localStorage;
  const today = options.today ?? champaignToday;
  root.classList.add("cal");
  root.innerHTML = `
    <aside class="cal__side">
      <div class="cal__mini">
        <div class="cal__mini-header">
          <span class="cal__mini-title"></span>
          <button type="button" class="cal__icon cal__mini-prev" aria-label="Previous month"><span data-icon="chevron-left"></span></button>
          <button type="button" class="cal__icon cal__mini-next" aria-label="Next month"><span data-icon="chevron-right"></span></button>
        </div>
        <div class="cal__mini-grid"></div>
      </div>
      <div class="cal__source">
        <h3>Google Calendar</h3>
        <p class="cal__source-status" role="status" aria-live="polite"></p>
        <details class="cal__source-help" data-help><summary>How?</summary><p class="hint">In Google Calendar, go to Settings → Import & export → Export, open the downloaded .zip, and choose the .ics file inside.</p></details>
        <button type="button" class="secondary-button cal__sign-in">Sign in to import</button>
        <label class="secondary-button cal__import" hidden><span>Import Google Calendar (.ics)</span><input type="file" accept=".ics,text/calendar" hidden /></label>
        <button type="button" class="link-button cal__remove" hidden>Remove imported calendar</button>
        <div class="cal__classes"></div>
      </div>
    </aside>
    <div class="cal__main">
      <div class="cal__toolbar">
        <button type="button" class="secondary-button cal__today">Today</button>
        <button type="button" class="cal__icon cal__prev" aria-label="Previous"><span data-icon="chevron-left"></span></button>
        <button type="button" class="cal__icon cal__next" aria-label="Next"><span data-icon="chevron-right"></span></button>
        <h3 class="cal__title"></h3>
        <div class="cal__views" role="group" aria-label="View">
          <button type="button" class="cal__view" data-view="week" aria-pressed="true">Week</button>
          <button type="button" class="cal__view" data-view="month" aria-pressed="false">Month</button>
        </div>
      </div>
      <div class="cal__body"></div>
    </div>`;
  fillIcons(root);
  const $ = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const fileInput = $<HTMLInputElement>('input[type="file"]');

  let classes: CampusClass[] = [];
  let imported: ImportedCalendar | null = null;
  let account: CalendarStore | null = null;
  /** The day the view is on; the week or month around it is shown. */
  let selected = today();
  let view: "week" | "month" = "week";
  /** The month the little calendar shows, which its own arrows move without changing the view. */
  let miniMonth = selected.slice(0, 7);

  const events = () => imported?.events ?? classesToEvents(classes);
  /** Clicking one of the person's classes finds it on the map. */
  const classIdFor = (title: string) => classes.find((campusClass) => campusClass.name.toLowerCase() === title.toLowerCase())?.id;

  function render(): void {
    const week = sundayOf(selected);
    $(".cal__title").textContent = view === "week" ? weekTitle(week) : monthTitle(selected.slice(0, 7));
    for (const button of root.querySelectorAll<HTMLButtonElement>(".cal__view")) {
      button.setAttribute("aria-pressed", String(button.dataset.view === view));
    }
    renderMini(week);
    renderSource();
    $(".cal__body").replaceChildren(...(view === "week" ? renderWeek(week) : renderMonth(selected.slice(0, 7))));
  }

  function renderMini(week: string): void {
    $(".cal__mini-title").textContent = monthTitle(miniMonth);
    const grid = $(".cal__mini-grid");
    grid.replaceChildren(...["S", "M", "T", "W", "T", "F", "S"].map((letter) => element("span", "cal__mini-weekday", letter)));
    for (const date of monthWeeks(miniMonth).flat()) {
      const day = element("button", "cal__mini-day", String(Number(date.slice(8))));
      day.type = "button";
      day.dataset.date = date;
      day.classList.toggle("is-other-month", date.slice(0, 7) !== miniMonth);
      day.classList.toggle("is-today", date === today());
      day.classList.toggle("is-selected", view === "week" ? sundayOf(date) === week : date.slice(0, 7) === selected.slice(0, 7));
      day.addEventListener("click", () => {
        selected = date;
        view = "week";
        render();
      });
      grid.append(day);
    }
  }

  function renderSource(): void {
    $(".cal__source-help").hidden = Boolean(imported);
    $(".cal__sign-in").hidden = Boolean(account);
    $(".cal__import").hidden = !account;
    $(".cal__remove").hidden = !imported;
    $(".cal__import span").textContent = imported ? "Import again" : "Import Google Calendar (.ics)";
    if (imported) {
      $(".cal__source-status").textContent = `Showing ${imported.fileName}, saved privately in your account.`;
    }
  }

  function renderWeek(week: string): HTMLElement[] {
    const dates = Array.from({ length: 7 }, (_, index) => addDays(week, index));
    const happening = eventsBetween(events(), dates[0], dates[6]);
    const parts: HTMLElement[] = [];
    if (!imported && classes.length === 0) {
      parts.push(element("p", "week__empty", "Add classes or import your Google Calendar to fill your week."));
    }
    if (happening.allDay.length) {
      const dayName = (date: string) => WEEKDAYS[dates.indexOf(date)][0] + WEEKDAYS[dates.indexOf(date)].slice(1).toLowerCase();
      parts.push(element("p", "week__all-day", `All day: ${happening.allDay.map((event) => `${dayName(event.date)} ${event.title}`).join("; ")}`));
    }
    const timed = happening.timed;
    const first = timed.length ? Math.floor(Math.min(...timed.map((event) => minutes(event.start))) / 60) : DEFAULT_HOURS.first;
    const last = timed.length ? Math.ceil(Math.max(...timed.map((event) => minutes(event.end))) / 60) : DEFAULT_HOURS.last;
    const span = (last - first) * 60;

    const grid = element("div", "week__grid");
    grid.style.setProperty("--days", "7");
    grid.style.setProperty("--hours", String(last - first));
    grid.append(element("div", "week__corner"));
    dates.forEach((date, index) => {
      const header = element("div", "week__day-name");
      header.classList.toggle("is-today", date === today());
      header.append(element("span", "week__weekday", WEEKDAYS[index]), element("span", "week__date", String(Number(date.slice(8)))));
      grid.append(header);
    });
    const hours = element("div", "week__hours");
    for (let hour = first; hour < last; hour++) {
      hours.append(element("div", "week__hour", hourLabel(hour)));
    }
    grid.append(hours);
    for (const date of dates) {
      const column = element("div", "week__column");
      column.classList.toggle("is-today", date === today());
      for (const block of layOut(timed.filter((event) => event.date === date))) {
        column.append(drawBlock(block, first, span));
      }
      grid.append(column);
    }
    parts.push(grid);
    const unscheduled = imported ? [] : unscheduledClasses(classes);
    if (unscheduled.length) {
      parts.push(element("p", "week__unscheduled", `No set time: ${unscheduled.join("; ")}`));
    }
    return parts;
  }

  function drawBlock(block: Block, firstHour: number, span: number): HTMLElement {
    const { event } = block;
    const classId = classIdFor(event.title);
    const button = element("button", "week__block");
    button.type = "button";
    button.title = [event.title, timeRange(event.start, event.end), event.location].filter(Boolean).join(" · ") + (classId ? ". Click to find it on the map." : "");
    button.style.background = courseColor(event.title);
    button.style.top = `${((block.start - firstHour * 60) / span) * 100}%`;
    button.style.height = `${((block.end - block.start) / span) * 100}%`;
    button.style.left = `${(block.lane / block.lanes) * 100}%`;
    button.style.width = `${100 / block.lanes}%`;
    button.append(element("strong", "", event.title), element("span", "", timeRange(event.start, event.end)));
    if (event.location) {
      button.append(element("span", "", event.location));
    }
    if (classId) {
      button.addEventListener("click", () => onPick(classId));
    } else {
      button.classList.add("week__block--event");
    }
    return button;
  }

  function renderMonth(month: string): HTMLElement[] {
    const weeks = monthWeeks(month);
    const happening = eventsBetween(events(), weeks[0][0], weeks.at(-1)!.at(-1)!);
    const grid = element("div", "cal__month");
    for (const weekday of WEEKDAYS) {
      grid.append(element("div", "cal__month-weekday", weekday));
    }
    for (const date of weeks.flat()) {
      const day = element("div", "cal__month-day");
      day.dataset.date = date;
      day.classList.toggle("is-other-month", date.slice(0, 7) !== month);
      const number = element("button", "cal__month-date", String(Number(date.slice(8))));
      number.type = "button";
      number.classList.toggle("is-today", date === today());
      number.title = "Show this week";
      number.addEventListener("click", () => {
        selected = date;
        view = "week";
        render();
      });
      day.append(number);
      const dayEvents = [
        ...happening.allDay.filter((event) => event.date === date).map((event) => ({ label: event.title, title: event.title })),
        ...happening.timed.filter((event) => event.date === date).map((event) => ({ label: `${shortTime(event.start)} ${event.title}`, title: event.title })),
      ];
      for (const event of dayEvents.slice(0, CHIPS_PER_DAY)) {
        const chip = element("span", "cal__chip", event.label);
        chip.style.setProperty("--chip-color", courseColor(event.title));
        day.append(chip);
      }
      if (dayEvents.length > CHIPS_PER_DAY) {
        day.append(element("span", "cal__more", `+${dayEvents.length - CHIPS_PER_DAY} more`));
      }
      grid.append(day);
    }
    return [grid];
  }

  /** Moves the view a week or a month, and the little calendar along with it. */
  function step(direction: 1 | -1): void {
    selected = view === "week" ? addDays(selected, 7 * direction) : `${addMonths(selected.slice(0, 7), direction)}-01`;
    miniMonth = selected.slice(0, 7);
    render();
  }

  $(".cal__prev").addEventListener("click", () => step(-1));
  $(".cal__next").addEventListener("click", () => step(1));
  $(".cal__today").addEventListener("click", () => {
    selected = today();
    miniMonth = selected.slice(0, 7);
    render();
  });
  $(".cal__mini-prev").addEventListener("click", () => {
    miniMonth = addMonths(miniMonth, -1);
    render();
  });
  $(".cal__mini-next").addEventListener("click", () => {
    miniMonth = addMonths(miniMonth, 1);
    render();
  });
  for (const button of root.querySelectorAll<HTMLButtonElement>(".cal__view")) {
    button.addEventListener("click", () => {
      view = button.dataset.view as "week" | "month";
      render();
    });
  }

  fileInput.addEventListener("change", async () => {
    const files = [...(fileInput.files ?? [])];
    if (files.length === 0) {
      return;
    }
    const texts = await Promise.all(files.map((file) => file.text()));
    const fileName = files.map((file) => file.name).join(", ");
    const parsed = texts.flatMap((text) => parseIcs(text));
    fileInput.value = "";
    if (parsed.length === 0) {
      $(".cal__source-status").textContent = `Couldn't find any events in ${fileName}. In Google Calendar, export your calendar and choose the .ics file inside the download.`;
      return;
    }
    const store = account;
    if (!store) {
      return;
    }
    // Repeating events always stay; one-time events from long ago are left out to keep it small.
    const cutoff = `${addDays(today(), -KEEP_PAST_DAYS)}T00:00`;
    imported = { fileName, events: parsed.filter((event) => event.repeat || event.end >= cutoff) };
    render();
    options.onCalendar?.(imported.events, true);
    try {
      await store.save(imported);
    } catch {
      $(".cal__source-status").textContent = `Showing ${fileName}, but couldn't save it to your account. Check your connection and import it again.`;
    }
  });
  $(".cal__remove").addEventListener("click", () => {
    const store = account;
    imported = null;
    $(".cal__source-status").textContent = "";
    render();
    options.onCalendar?.(null, false);
    void store?.remove().catch(() => {
      $(".cal__source-status").textContent = "Couldn't remove it from your account. Check your connection and try again.";
    });
  });
  $(".cal__sign-in").addEventListener("click", () =>
    options.askToSignIn?.("Sign in to import your Google Calendar."),
  );

  /** A calendar imported before calendars were saved in accounts, removed from the browser once taken. */
  function takeOldCalendar(): ImportedCalendar | null {
    try {
      const old = JSON.parse(storage.getItem(OLD_STORAGE_KEY) ?? "null") as ImportedCalendar | null;
      storage.removeItem(OLD_STORAGE_KEY);
      return old;
    } catch {
      return null;
    }
  }

  return {
    classesSlot: $(".cal__classes"),
    show(latest) {
      classes = latest;
      render();
    },
    async useAccount(store) {
      account = store;
      imported = null;
      $(".cal__source-status").textContent = "";
      if (store) {
        let saved: ImportedCalendar | null = null;
        try {
          saved = await store.load();
        } catch {
          $(".cal__source-status").textContent = "Couldn't load your Google Calendar from your account. Reload to try again.";
        }
        if (account !== store) {
          return; // Signed out or switched accounts meanwhile.
        }
        const old = takeOldCalendar();
        if (!saved && old) {
          saved = old;
          await store.save(old).catch(() => {});
        }
        imported = saved;
      }
      render();
      options.onCalendar?.(imported?.events ?? null, false);
    },
  };
}
