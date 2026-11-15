import { describe, expect, it } from "vitest";
import { eventsInWeek, mondayOf, parseIcs } from "../src/icsCalendar.ts";

/** A made-up export in the shape Google Calendar uses (lines over 75 characters wrap with a leading space). */
const ics = (events: string[]) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", "X-WR-TIMEZONE:America/Chicago", ...events.flatMap((event) => ["BEGIN:VEVENT", ...event.trim().split("\n"), "END:VEVENT"]), "END:VCALENDAR"].join(
    "\r\n",
  );

const lecture = `DTSTART;TZID=America/Chicago:20260915T130000
DTEND;TZID=America/Chicago:20260915T135000
RRULE:FREQ=WEEKLY;WKST=SU;BYDAY=TU,TH
UID:lecture@test
SUMMARY:CS 124`;

/** The week of Monday, Sept 21, 2026. */
const sept21 = "2026-09-21";
const titles = (week: ReturnType<typeof eventsInWeek>) => week.timed.map((event) => `${event.date} ${event.start}–${event.end} ${event.title}`);

describe("parseIcs", () => {
  it("reads each event's title, place, and times, joining lines Google wrapped", () => {
    const [event] = parseIcs(
      ics([
        `DTSTART;TZID=America/Chicago:20261007T133000
DTEND;TZID=America/Chicago:20261007T140000
UID:advising@test
SUMMARY:CS Freshman
  Advising
LOCATION:1210 Siebel Center\\, Urbana`,
      ]),
    );
    expect(event).toMatchObject({ title: "CS Freshman Advising", location: "1210 Siebel Center, Urbana", start: "2026-10-07T13:30", end: "2026-10-07T14:00", allDay: false });
  });

  it("turns UTC times into Champaign time, in daylight and standard time", () => {
    const [september, january] = parseIcs(
      ics([
        "DTSTART:20260915T190000Z\nDTEND:20260915T195000Z\nUID:a@test\nSUMMARY:Quiz",
        "DTSTART:20270115T150000Z\nDTEND:20270115T160000Z\nUID:b@test\nSUMMARY:Meeting",
      ]),
    );
    expect([september.start, september.end]).toEqual(["2026-09-15T14:00", "2026-09-15T14:50"]);
    expect(january.start).toBe("2027-01-15T09:00");
  });

  it("leaves out canceled events", () => {
    expect(parseIcs(ics(["DTSTART:20260915T190000Z\nDTEND:20260915T195000Z\nUID:c@test\nSTATUS:CANCELLED\nSUMMARY:Gone"]))).toEqual([]);
  });
});

describe("eventsInWeek", () => {
  it("repeats a weekly event on its days, starting from its first date", () => {
    const events = parseIcs(ics([lecture]));
    expect(titles(eventsInWeek(events, sept21))).toEqual(["2026-09-22 13:00–13:50 CS 124", "2026-09-24 13:00–13:50 CS 124"]);
    expect(titles(eventsInWeek(events, "2026-09-07"))).toEqual([]);
  });

  it("stops at the end date, and skips dates that were removed", () => {
    const events = parseIcs(
      ics([
        `DTSTART;TZID=America/Chicago:20260917T170000
DTEND;TZID=America/Chicago:20260917T182000
RRULE:FREQ=WEEKLY;UNTIL=20260925T045959Z;BYDAY=TH
UID:las@test
SUMMARY:LAS 101`,
        `${lecture.replace("lecture@test", "skipped@test")}
EXDATE;TZID=America/Chicago:20260922T130000`,
      ]),
    );
    expect(titles(eventsInWeek(events, sept21))).toEqual(["2026-09-24 13:00–13:50 CS 124", "2026-09-24 17:00–18:20 LAS 101"]);
    expect(titles(eventsInWeek(events, "2026-09-28"))).toEqual(["2026-09-29 13:00–13:50 CS 124", "2026-10-01 13:00–13:50 CS 124"]);
  });

  it("shows a single changed meeting instead of the usual one", () => {
    const events = parseIcs(
      ics([
        lecture,
        `DTSTART;TZID=America/Chicago:20260922T150000
DTEND;TZID=America/Chicago:20260922T155000
RECURRENCE-ID;TZID=America/Chicago:20260922T130000
UID:lecture@test
SUMMARY:CS 124 (moved)`,
      ]),
    );
    expect(titles(eventsInWeek(events, sept21))).toEqual(["2026-09-22 15:00–15:50 CS 124 (moved)", "2026-09-24 13:00–13:50 CS 124"]);
  });

  it("puts all-day events in their own row, and splits events that run past midnight", () => {
    const events = parseIcs(
      ics([
        "DTSTART;VALUE=DATE:20260923\nDTEND;VALUE=DATE:20260924\nUID:d@test\nSUMMARY:Career Fair",
        "DTSTART:20260925T040000Z\nDTEND:20260925T080000Z\nUID:e@test\nSUMMARY:Night flight",
      ]),
    );
    const week = eventsInWeek(events, sept21);
    expect(week.allDay.map((event) => `${event.date} ${event.title}`)).toEqual(["2026-09-23 Career Fair"]);
    expect(titles(week)).toEqual(["2026-09-24 23:00–24:00 Night flight", "2026-09-25 00:00–03:00 Night flight"]);
  });

  it("repeats daily events, and every other week when the event says so", () => {
    const events = parseIcs(
      ics([
        "DTSTART;TZID=America/Chicago:20260921T080000\nDTEND;TZID=America/Chicago:20260921T081500\nRRULE:FREQ=DAILY;COUNT=3\nUID:f@test\nSUMMARY:Stand-up",
        "DTSTART;TZID=America/Chicago:20260914T090000\nDTEND;TZID=America/Chicago:20260914T100000\nRRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO\nUID:g@test\nSUMMARY:Biweekly",
      ]),
    );
    expect(titles(eventsInWeek(events, sept21))).toEqual(["2026-09-21 08:00–08:15 Stand-up", "2026-09-22 08:00–08:15 Stand-up", "2026-09-23 08:00–08:15 Stand-up"]);
    expect(titles(eventsInWeek(events, "2026-09-28"))).toEqual(["2026-09-28 09:00–10:00 Biweekly"]);
  });
});

describe("mondayOf", () => {
  it("finds the Monday a week starts on", () => {
    expect(mondayOf("2026-09-24")).toBe("2026-09-21");
    expect(mondayOf("2026-09-27")).toBe("2026-09-21");
    expect(mondayOf("2026-09-21")).toBe("2026-09-21");
  });
});
