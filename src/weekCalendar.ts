import { describeSchedule } from "./courseCatalog.ts";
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
  const half = hour < 12 ? "AM" : "PM";
  return `${hour % 12 || 12} ${half}`;
}

export function setUpWeekCalendar(root: HTMLElement, onPick: (classId: string) => void): { show(classes: CampusClass[]): void } {
  root.classList.add("week");
  return {
    show(classes) {
      const layout = weekLayout(classes);
      const span = (layout.lastHour - layout.firstHour) * 60;
      const parts: HTMLElement[] = [];

      if (classes.length === 0) {
        const empty = document.createElement("p");
        empty.className = "week__empty";
        empty.textContent = "Your week will show here once you add classes.";
        parts.push(empty);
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
        name.textContent = day.label;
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
          const button = document.createElement("button");
          button.type = "button";
          button.className = "week__block";
          button.title = `${block.title} · ${block.time} · ${block.detail}. Click to find it on the map.`;
          button.style.top = `${((block.start - layout.firstHour * 60) / span) * 100}%`;
          button.style.height = `${((block.end - block.start) / span) * 100}%`;
          button.style.left = `${(block.lane / block.lanes) * 100}%`;
          button.style.width = `${100 / block.lanes}%`;
          const title = document.createElement("strong");
          title.textContent = block.title;
          const time = document.createElement("span");
          time.textContent = block.time;
          const detail = document.createElement("span");
          detail.textContent = block.detail;
          button.append(title, time, detail);
          button.addEventListener("click", () => onPick(block.classId));
          column.append(button);
        }
        grid.append(column);
      }
      parts.push(grid);

      if (layout.unscheduled.length) {
        const note = document.createElement("p");
        note.className = "week__unscheduled";
        note.textContent = `No set time: ${layout.unscheduled.join("; ")}`;
        parts.push(note);
      }
      root.replaceChildren(...parts);
    },
  };
}
