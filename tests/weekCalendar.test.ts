// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { courseColor } from "../src/calendarView.ts";
import type { CampusClass } from "../src/myClasses.ts";
import { type CalendarStore, type ImportedCalendar, setUpWeekCalendar } from "../src/weekCalendar.ts";

function picked(id: string, name: string, days: string, start: string | null, end: string | null, type = "Lecture", room: string | null = "144", buildingName = "Armory"): CampusClass {
  return {
    id,
    name,
    buildingName,
    latitude: 40.104,
    longitude: -88.236,
    addedAt: 1,
    schedule: { title: "Course", section: "A", crn: id, type, days, start, end, room, semester: "Fall 2026" },
  };
}

const math = picked("m", "MATH 231", "TR", "10:00", "10:50", "Discussion/Recitation");
const clcv = picked("c", "CLCV 224", "TR", "15:30", "16:20", "Lecture", "THEAT", "Lincoln Hall");
const handAdded: CampusClass = { id: "h", name: "CS 124", buildingName: "Siebel Center for Computer Science", latitude: 40.11, longitude: -88.22, addedAt: 2 };

/** A made-up export: a class on Tuesdays and Thursdays, a one-off meeting, and an all-day event. */
const exported = [
  "BEGIN:VCALENDAR",
  "BEGIN:VEVENT",
  "DTSTART;TZID=America/Chicago:20260915T100000",
  "DTEND;TZID=America/Chicago:20260915T105000",
  "RRULE:FREQ=WEEKLY;BYDAY=TU,TH",
  "UID:math@test",
  "SUMMARY:MATH 231",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "DTSTART:20260930T230000Z",
  "DTEND:20261001T000000Z",
  "UID:club@test",
  "SUMMARY:Club meeting",
  "LOCATION:Armory 136",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "DTSTART;VALUE=DATE:20261002",
  "DTEND;VALUE=DATE:20261003",
  "UID:fair@test",
  "SUMMARY:Career Fair",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

class MemoryStorage {
  values = new Map<string, string>();
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
}

let root: HTMLElement;
let onPick: ReturnType<typeof vi.fn<(classId: string) => void>>;
let storage: MemoryStorage;
let askToSignIn: ReturnType<typeof vi.fn<(reason: string) => void>>;
/** Today is Wednesday, Sept 30, 2026 in these tests. */
const setUp = () => setUpWeekCalendar(root, onPick, { storage, today: () => "2026-09-30", askToSignIn });

beforeEach(() => {
  document.body.innerHTML = `<div id="calendar"></div>`;
  root = document.querySelector("#calendar")!;
  onPick = vi.fn<(classId: string) => void>();
  storage = new MemoryStorage();
  askToSignIn = vi.fn<(reason: string) => void>();
});

const title = () => root.querySelector(".cal__title")!.textContent;
const click = (selector: string) => root.querySelector<HTMLElement>(selector)!.click();
const blockTitles = () => [...root.querySelectorAll(".week__block strong")].map((each) => each.textContent);
const dayHeaders = () => [...root.querySelectorAll(".week__day-name")].map((day) => day.textContent);

async function importFile(text: string, name = "nitya@gmail.com.ics"): Promise<void> {
  const input = root.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { value: [new File([text], name, { type: "text/calendar" })], configurable: true });
  input.dispatchEvent(new Event("change"));
  await vi.waitFor(() => expect(root.querySelector(".cal__source-status")!.textContent).not.toBe(""));
}

describe("the week, like Google Calendar", () => {
  it("opens on this week, Sunday to Saturday, with today circled", () => {
    setUp().show([math]);
    expect(title()).toBe("Sep – Oct 2026");
    expect(dayHeaders()).toEqual(["SUN27", "MON28", "TUE29", "WED30", "THU1", "FRI2", "SAT3"]);
    expect(root.querySelector(".week__day-name.is-today")!.textContent).toBe("WED30");
  });

  it("shows your classes on their days, each course in its own color, and finds one on the map when clicked", () => {
    setUp().show([math, clcv]);
    expect(blockTitles()).toEqual(["MATH 231", "CLCV 224", "MATH 231", "CLCV 224"]);
    const block = root.querySelector<HTMLElement>(".week__block")!;
    expect(block.style.background).toBe(courseColor("MATH 231"));
    expect(block.textContent).toContain("Armory, Room 144");
    block.click();
    expect(onPick).toHaveBeenCalledWith("m");
  });

  it("moves a week at a time with the arrows, and Today comes back", () => {
    setUp().show([math]);
    click(".cal__next");
    expect(title()).toBe("October 2026");
    click(".cal__prev");
    click(".cal__prev");
    expect(title()).toBe("September 2026");
    click(".cal__today");
    expect(title()).toBe("Sep – Oct 2026");
  });

  it("says how to fill it in when there are no classes, and lists classes without set times", () => {
    setUp().show([]);
    expect(root.querySelector(".week__empty")!.textContent).toBe("Add classes or import your Google Calendar to fill your week.");
    setUp().show([math, handAdded]);
    expect(root.querySelector(".week__unscheduled")!.textContent).toBe("No set time: CS 124 · Siebel Center for Computer Science");
  });
});

describe("the little month calendar", () => {
  it("jumps to the week of any day you click, and marks that week and today", () => {
    setUp().show([math]);
    expect(root.querySelector(".cal__mini-title")!.textContent).toBe("September 2026");
    expect(root.querySelector(".cal__mini-day.is-today")!.textContent).toBe("30");
    root.querySelector<HTMLButtonElement>('.cal__mini-day[data-date="2026-09-15"]')!.click();
    expect(title()).toBe("September 2026");
    expect(dayHeaders()[0]).toBe("SUN13");
    expect(root.querySelectorAll(".cal__mini-day.is-selected")).toHaveLength(7);
  });

  it("changes months with its own arrows without moving the week", () => {
    setUp().show([math]);
    click(".cal__mini-next");
    expect(root.querySelector(".cal__mini-title")!.textContent).toBe("October 2026");
    expect(title()).toBe("Sep – Oct 2026");
    root.querySelector<HTMLButtonElement>('.cal__mini-day[data-date="2026-10-20"]')!.click();
    expect(dayHeaders()[0]).toBe("SUN18");
  });
});

describe("Week and Month", () => {
  it("switches to a month grid with each day's events, and back to a day's week when it's clicked", () => {
    setUp().show([math]);
    click('.cal__view[data-view="month"]');
    expect(root.querySelector('.cal__view[data-view="month"]')!.getAttribute("aria-pressed")).toBe("true");
    expect(title()).toBe("September 2026");
    const october1 = root.querySelector<HTMLElement>('.cal__month-day[data-date="2026-10-01"]')!;
    expect(october1.querySelector(".cal__chip")!.textContent).toBe("10am MATH 231");
    click(".cal__next");
    expect(title()).toBe("October 2026");
    root.querySelector<HTMLButtonElement>('.cal__month-day[data-date="2026-10-06"] .cal__month-date')!.click();
    expect(root.querySelector('.cal__view[data-view="week"]')!.getAttribute("aria-pressed")).toBe("true");
    expect(dayHeaders()[0]).toBe("SUN4");
  });

  it("keeps a busy day short, with how many more there are", () => {
    const busy = ["08:00", "09:00", "10:00", "11:00", "12:00"].map((start, index) => picked(`b${index}`, `CLASS ${index}`, "W", start, `${start.slice(0, 2)}:50`));
    setUp().show(busy);
    click('.cal__view[data-view="month"]');
    const day = root.querySelector<HTMLElement>('.cal__month-day[data-date="2026-09-30"]')!;
    expect(day.querySelectorAll(".cal__chip")).toHaveLength(3);
    expect(day.querySelector(".cal__more")!.textContent).toBe("+2 more");
  });
});

describe("your Google Calendar, saved in your account", () => {
  /** A stand-in for the calendar saved in someone's account. */
  class AccountCalendar implements CalendarStore {
    saved: ImportedCalendar | null = null;
    async load() {
      return this.saved;
    }
    async save(calendar: ImportedCalendar) {
      this.saved = calendar;
    }
    async remove() {
      this.saved = null;
    }
  }

  const signedIn = async (account = new AccountCalendar()) => {
    const calendar = setUp();
    calendar.show([clcv]);
    await calendar.useAccount(account);
    return { calendar, account };
  };

  it("sits in its own box beside the calendar, with how to get the file", async () => {
    await signedIn();
    const box = root.querySelector(".cal__source")!;
    expect(box.querySelector(".cal__import")!.textContent).toContain("Import Google Calendar");
    expect(box.textContent).toContain("Settings → Import & export → Export");
    // Folded away under a short "How?" until someone wants it.
    expect(box.querySelector("details:not([open]) > summary")!.textContent).toBe("How?");
    expect(box.querySelector<HTMLElement>(".cal__remove")!.hidden).toBe(true);
  });

  it("asks you to sign in first, since it's saved in your account", () => {
    setUp().show([clcv]);
    expect(root.querySelector<HTMLElement>(".cal__import")!.hidden).toBe(true);
    click(".cal__sign-in");
    expect(askToSignIn).toHaveBeenCalled();
  });

  it("saves an import to your account and shows it, with all-day events in their own row", async () => {
    const { account } = await signedIn();
    await importFile(exported);
    expect(root.querySelector(".cal__source-status")!.textContent).toBe("Showing nitya@gmail.com.ics, saved privately in your account.");
    expect(root.querySelector(".cal__import")!.textContent).toContain("Import again");
    expect(blockTitles()).toEqual(["MATH 231", "Club meeting", "MATH 231"]);
    expect(root.querySelector(".week__all-day")!.textContent).toContain("Career Fair");
    expect(account.saved?.fileName).toBe("nitya@gmail.com.ics");
    expect(storage.values.size).toBe(0);
  });

  it("comes back whenever you sign in, and goes away when you sign out", async () => {
    const account = new AccountCalendar();
    await signedIn(account);
    await importFile(exported);

    const elsewhere = setUp();
    elsewhere.show([clcv]);
    expect(blockTitles()).toEqual(["CLCV 224", "CLCV 224"]);
    await elsewhere.useAccount(account);
    expect(blockTitles()).toContain("Club meeting");

    await elsewhere.useAccount(null);
    expect(blockTitles()).toEqual(["CLCV 224", "CLCV 224"]);
  });

  it("Remove deletes it from your account and brings back your classes", async () => {
    const { account } = await signedIn();
    await importFile(exported);
    click(".cal__remove");
    await vi.waitFor(() => expect(account.saved).toBeNull());
    expect(blockTitles()).toEqual(["CLCV 224", "CLCV 224"]);
  });

  it("moves a calendar imported before (kept in this browser) into your account", async () => {
    storage.setItem("importedCalendar.v1", JSON.stringify({ fileName: "old.ics", events: [] }));
    const { account } = await signedIn();
    expect(account.saved?.fileName).toBe("old.ics");
    expect(storage.values.size).toBe(0);
  });

  it("says when a file has no events in it", async () => {
    await signedIn();
    await importFile("hello", "notes.txt");
    expect(root.querySelector(".cal__source-status")!.textContent).toBe(
      "Couldn't find any events in notes.txt. In Google Calendar, export your calendar and choose the .ics file inside the download.",
    );
  });
});
