import { type CalendarMatch, findCalendarClasses, matchCalendarClass, semesterFor } from "./calendarClasses.ts";
import { type CourseCatalog, describeSchedule, type NewClass } from "./courseCatalog.ts";
import type { CalendarEvent } from "./icsCalendar.ts";
import type { CampusClass } from "./myClasses.ts";

export interface CalendarClassesOptions {
  catalog: CourseCatalog;
  /** The person's classes now, so ones they already have aren't offered again. */
  classes(): CampusClass[];
  addClasses(classes: NewClass[]): Promise<void>;
}

/** One class found in the calendar, as a row in the list. */
interface Row {
  name: string;
  match: CalendarMatch;
  /** The section picked, when two meet at the same time. */
  chosenCrn: string | null;
  checked: boolean;
}

/**
 * Under Your week's import button: the classes found in the imported Google Calendar, each with its
 * building (or a section to pick, or why it couldn't be matched), checked to be added to My Classes
 * and the map. It looks right after an import, and again whenever "Find classes in my calendar" is
 * clicked.
 */
export function setUpCalendarClasses(root: HTMLElement, options: CalendarClassesOptions): { calendarChanged(events: CalendarEvent[] | null, justImported: boolean): Promise<void> } {
  let events: CalendarEvent[] | null = null;
  let rows: Row[] = [];
  let status = "";

  const alreadyHave = (added: NewClass) =>
    options
      .classes()
      .some((mine) => mine.schedule?.crn === added.schedule.crn && mine.schedule.days === added.schedule.days && mine.schedule.start === added.schedule.start);

  async function find(): Promise<void> {
    if (!events) {
      return;
    }
    const semesters = await options.catalog.semesters();
    const found: Row[] = [];
    for (const calendarClass of findCalendarClasses(events)) {
      const semester = semesterFor(calendarClass.startDate, semesters);
      if (semester) {
        // A title like "Apt 302" isn't a course: only subjects UIUC teaches count, when the list is known.
        const subjects = await options.catalog.subjects(semester);
        if (subjects.length > 0 && !subjects.some((subject) => subject.id === calendarClass.subject)) {
          continue;
        }
      }
      const course = semester ? await options.catalog.course(semester, calendarClass.subject, calendarClass.number) : null;
      const buildings = semester ? await options.catalog.buildings(semester) : {};
      let match = matchCalendarClass(calendarClass, course, buildings, semester ?? "");
      const label = `${calendarClass.subject} ${calendarClass.number}`;
      if (match.kind === "matched") {
        const fresh = match.classes.filter((each) => !alreadyHave(each));
        if (fresh.length === 0) {
          continue;
        }
        match = { kind: "matched", classes: fresh };
        const first = fresh[0];
        found.push({ name: `${label} · ${describeSchedule(first.schedule)} · ${first.building.name}`, match, chosenCrn: null, checked: true });
      } else if (match.kind === "choose") {
        if (match.options.some((option) => option.classes.length > 0 && option.classes.every(alreadyHave))) {
          continue;
        }
        found.push({ name: `${label} · ${describeSchedule(calendarClass)}`, match, chosenCrn: null, checked: false });
      } else {
        found.push({ name: `${label} · ${describeSchedule(calendarClass)}`, match, chosenCrn: null, checked: false });
      }
    }
    rows = found;
    status = rows.length ? `Found ${rows.length} class${rows.length === 1 ? "" : "es"} in your calendar.` : "No new classes found in your calendar.";
    render();
  }

  /** The classes a row adds: its match, or the section picked; none when unchecked or nothing's picked. */
  function classesOf(row: Row): NewClass[] {
    if (!row.checked) {
      return [];
    }
    if (row.match.kind === "matched") {
      return row.match.classes;
    }
    if (row.match.kind === "choose") {
      return row.match.options.find((option) => option.crn === row.chosenCrn)?.classes ?? [];
    }
    return [];
  }

  async function add(button: HTMLButtonElement): Promise<void> {
    const adding = rows.filter((row) => classesOf(row).length > 0);
    const classes = adding.flatMap(classesOf);
    if (classes.length === 0) {
      status = "Check the classes to add first.";
      render();
      return;
    }
    button.disabled = true;
    try {
      await options.addClasses(classes);
      rows = rows.filter((row) => !adding.includes(row));
      status = `Added ${classes.length} class${classes.length === 1 ? "" : "es"}. They're in My Classes and on the map.`;
    } catch {
      status = "Couldn't add them. Check your connection and try again.";
    }
    render();
  }

  function render(): void {
    if (!events) {
      root.replaceChildren();
      return;
    }
    const box = document.createElement("div");
    box.className = "cal-classes";
    const findButton = document.createElement("button");
    findButton.type = "button";
    findButton.className = "link-button cal-classes__find";
    findButton.textContent = "Find classes in my calendar";
    findButton.addEventListener("click", () => void find());
    box.append(findButton);
    if (status) {
      const line = document.createElement("p");
      line.className = "cal-classes__status";
      line.setAttribute("role", "status");
      line.textContent = status;
      box.append(line);
    }
    if (rows.length > 0) {
      const list = document.createElement("ul");
      list.className = "cal-classes__list";
      list.append(...rows.map(buildRow));
      const addButton = document.createElement("button");
      addButton.type = "button";
      addButton.className = "cal-classes__add";
      addButton.textContent = "Add classes";
      addButton.addEventListener("click", () => void add(addButton));
      box.append(list, addButton);
    }
    root.replaceChildren(box);
  }

  function buildRow(row: Row): HTMLLIElement {
    const item = document.createElement("li");
    item.className = "cal-classes__item";
    const name = document.createElement("span");
    name.className = "cal-classes__name";
    name.textContent = row.name;
    if (row.match.kind === "unmatched") {
      const note = document.createElement("p");
      note.className = "cal-classes__note";
      note.textContent = row.match.reason;
      item.append(name, note);
      return item;
    }
    const label = document.createElement("label");
    label.className = "inline";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = row.checked;
    box.disabled = row.match.kind === "choose" && !row.chosenCrn;
    box.addEventListener("change", () => (row.checked = box.checked));
    label.append(box, name);
    item.append(label);
    if (row.match.kind === "choose") {
      const pick = document.createElement("select");
      pick.setAttribute("aria-label", `Which section of ${row.name.split(" · ")[0]}`);
      const option = (text: string, value: string) => {
        const made = document.createElement("option");
        made.value = value;
        made.textContent = text;
        return made;
      };
      pick.append(option("Pick your section", ""), ...row.match.options.map((choice) => option(choice.label, choice.crn)));
      pick.value = row.chosenCrn ?? "";
      pick.addEventListener("change", () => {
        // Picking a section checks it, ready to add.
        row.chosenCrn = pick.value || null;
        row.checked = Boolean(row.chosenCrn);
        box.checked = row.checked;
        box.disabled = !row.chosenCrn;
      });
      item.append(pick);
    }
    return item;
  }

  return {
    async calendarChanged(latest, justImported) {
      events = latest;
      rows = [];
      status = "";
      render();
      if (latest && justImported) {
        await find();
      }
    },
  };
}
