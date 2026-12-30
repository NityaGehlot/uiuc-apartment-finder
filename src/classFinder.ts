import {
  type CatalogCourse,
  type CatalogSection,
  type CourseCatalog,
  type NewClass,
  parseCourseQuery,
  sectionSummary,
  sectionToClasses,
} from "./courseCatalog.ts";
import type { CampusClass } from "./myClasses.ts";
import { parseSelfServicePage } from "./selfServicePaste.ts";

export interface ClassFinderServices {
  catalog: CourseCatalog;
  /** The person's classes now, so sections they already added can't be added twice. */
  classes(): CampusClass[];
  addClasses(classes: NewClass[]): Promise<void>;
  /** Saves the dates the class runs on classes already added (from a pasted schedule). */
  addDates(updates: ClassDates[]): Promise<void>;
}

/** The dates one already-added class runs, from a pasted Self-Service schedule. */
export interface ClassDates {
  classId: string;
  startDate?: string;
  endDate?: string;
}

/** A course found by search or paste, with the sections to choose from and which start checked. */
interface FoundCourse {
  subject: string;
  number: string;
  course: CatalogCourse;
  checkedCrns: Set<string>;
  /** A section typed after the course that the course doesn't have. */
  missingSection?: string;
  /** When each pasted section begins and ends, by CRN, as the Self-Service page said. */
  datesByCrn?: Map<string, { startDate?: string; endDate?: string }>;
}

/**
 * "Find your class" in My classes: pick a semester, type a course ("MATH 231") or a CRN, and check the
 * sections you're in; or paste Self-Service's Schedule Details page and every class on it is found.
 * The days, times, and building come from Course Explorer.
 */
export function setUpClassFinder(root: HTMLElement, services: ClassFinderServices): void {
  root.classList.add("class-finder");
  root.innerHTML = `
    <label class="class-finder__semester">Semester <select name="semester"></select></label>
    <form class="class-finder__search" novalidate>
      <label>Course or CRN <input name="course" autocomplete="off" placeholder="e.g. MATH 231 or 46882" /></label>
      <button type="submit">Find</button>
    </form>
    <details class="class-finder__paste-area">
      <summary>Or paste your schedule from Self-Service</summary>
      <form class="class-finder__paste" novalidate>
        <ol class="class-finder__steps">
          <li>Go to <a href="https://experience.elluciancloud.com/illinois/" target="_blank" rel="noopener noreferrer">Illinois Self-Service</a> (opens in a new tab).</li>
          <li>In the Student Services box, click Class Registration.</li>
          <li>Click View Class Schedules.</li>
          <li>Click the Schedule Details button in the bottom half of the screen.</li>
          <li>Select all your classes there, copy them, and paste them below.</li>
        </ol>
        <textarea name="pasted" rows="4" placeholder="Calculus II | Mathematics 231 Section EDE | …  CRN: 46882"></textarea>
        <button type="submit" class="secondary-button">Find my classes</button>
      </form>
    </details>
    <p class="class-finder__status" role="status" aria-live="polite"></p>
    <div class="class-finder__results"></div>
    <button type="button" class="class-finder__add" hidden>Add checked classes</button>`;

  const semesterSelect = root.querySelector<HTMLSelectElement>('select[name="semester"]')!;
  const courseInput = root.querySelector<HTMLInputElement>('input[name="course"]')!;
  const pasted = root.querySelector<HTMLTextAreaElement>('textarea[name="pasted"]')!;
  const status = root.querySelector<HTMLElement>(".class-finder__status")!;
  const results = root.querySelector<HTMLElement>(".class-finder__results")!;
  const addButton = root.querySelector<HTMLButtonElement>(".class-finder__add")!;
  let found: FoundCourse[] = [];

  const ready = services.catalog.semesters().then((semesters) => {
    semesterSelect.replaceChildren(
      ...semesters.map((semester) => {
        const option = document.createElement("option");
        option.value = semester.id;
        option.textContent = semester.label;
        return option;
      }),
    );
  });
  const semester = () => ({
    id: semesterSelect.value,
    label: semesterSelect.selectedOptions[0]?.textContent ?? "",
  });
  const setStatus = (message: string) => {
    status.textContent = message;
  };
  const alreadyAdded = (section: CatalogSection) => services.classes().some((existing) => existing.schedule?.crn === section.crn);

  function show(courses: FoundCourse[]): void {
    found = courses;
    results.replaceChildren(
      ...courses.map(({ subject, number, course, checkedCrns }) => {
        const group = document.createElement("fieldset");
        const heading = document.createElement("legend");
        heading.className = "class-finder__course";
        heading.textContent = `${subject} ${number} · ${course.title}`;
        group.append(heading);
        for (const section of course.sections) {
          const label = document.createElement("label");
          label.className = "class-finder__choice";
          const box = document.createElement("input");
          box.type = "checkbox";
          box.value = section.crn;
          box.dataset.course = `${subject} ${number}`;
          const added = alreadyAdded(section);
          box.checked = !added && checkedCrns.has(section.crn);
          box.disabled = added;
          label.append(box, sectionSummary(section) + (added ? " (already added)" : ""));
          group.append(label);
        }
        return group;
      }),
    );
    addButton.hidden = courses.length === 0;
  }

  /** The course for what was typed, with the section typed (or a CRN's own) checked; or a message saying why there's none. */
  async function lookUp(text: string): Promise<FoundCourse | string> {
    const query = parseCourseQuery(text);
    if (!query) {
      return 'Type a course like "MATH 231" or a 5-digit CRN like 46882.';
    }
    const { id, label } = semester();
    const where = "crn" in query ? await services.catalog.courseForCrn(id, query.crn) : query;
    if (!where) {
      return `No class has CRN ${"crn" in query ? query.crn : ""} in ${label}.`;
    }
    const course = await services.catalog.course(id, where.subject, where.number);
    if (!course) {
      return `${where.subject} ${where.number} isn't offered in ${label}. Check the number, or pick another semester.`;
    }
    const typedSection = "crn" in query ? undefined : query.section;
    const crn = "crn" in query ? query.crn : course.sections.find((each) => each.section.toUpperCase() === typedSection)?.crn;
    return {
      subject: where.subject,
      number: where.number,
      course,
      checkedCrns: new Set(crn ? [crn] : []),
      ...(typedSection && !crn ? { missingSection: typedSection } : {}),
    };
  }

  root.querySelector<HTMLFormElement>(".class-finder__search")!.addEventListener("submit", async (event) => {
    event.preventDefault();
    setStatus("Looking it up…");
    await ready;
    const result = await lookUp(courseInput.value);
    if (typeof result === "string") {
      show([]);
      setStatus(result);
      return;
    }
    show([result]);
    // A course can have dozens of sections; bring the one asked for into view.
    results.querySelector<HTMLInputElement>("input:checked")?.parentElement?.scrollIntoView({ block: "nearest" });
    if (result.missingSection) {
      setStatus(`${result.subject} ${result.number} has no section ${result.missingSection} in ${semester().label}. Check the sections you're in.`);
      return;
    }
    setStatus(result.checkedCrns.size ? "Here's that section. Check any others you're in too, like its lecture or lab." : "Check the sections you're in.");
  });

  root.querySelector<HTMLFormElement>(".class-finder__paste")!.addEventListener("submit", async (event) => {
    event.preventDefault();
    setStatus("Looking it up…");
    await ready;
    const { id } = semester();
    const courses = new Map<string, FoundCourse>();
    let classCount = 0;
    for (const entry of parseSelfServicePage(pasted.value, await services.catalog.subjects(id))) {
      const where =
        entry.subject && entry.number
          ? { subject: entry.subject, number: entry.number }
          : entry.crn
            ? await services.catalog.courseForCrn(id, entry.crn)
            : null;
      const course = where && (await services.catalog.course(id, where.subject, where.number));
      const section = course?.sections.find((candidate) => candidate.crn === entry.crn || candidate.section === entry.section);
      if (!where || !course || !section) {
        continue;
      }
      const key = `${where.subject} ${where.number}`;
      const group = courses.get(key) ?? {
        ...where,
        course,
        checkedCrns: new Set<string>(),
      };
      if (!group.checkedCrns.has(section.crn)) {
        // A page pasted twice lists each class twice; count it once.
        group.checkedCrns.add(section.crn);
        classCount++;
      }
      if (entry.startDate || entry.endDate) {
        (group.datesByCrn ??= new Map()).set(section.crn, { startDate: entry.startDate, endDate: entry.endDate });
      }
      courses.set(key, group);
    }
    // Only the sections on the schedule: a course like MATH 231 has dozens, which would bury them.
    show([...courses.values()].map((group) => ({ ...group, course: { ...group.course, sections: group.course.sections.filter((each) => group.checkedCrns.has(each.crn)) } })));
    if (classCount === 0) {
      setStatus("Couldn't find any classes in that. Copy the whole Schedule Details page from Self-Service, including the CRNs.");
      return;
    }
    const pastedDates = new Map([...courses.values()].flatMap((group) => [...(group.datesByCrn ?? [])]));
    const existing = services.classes();
    const pastedCrns = [...courses.values()].flatMap((group) => [...group.checkedCrns]);
    const newCount = pastedCrns.filter((crn) => !existing.some((campusClass) => campusClass.schedule?.crn === crn)).length;
    const found =
      newCount > 0
        ? `Found ${newCount} class${newCount === 1 ? "" : "es"} on your schedule. Uncheck any you don't want, then add them.`
        : "Every class on your schedule is already added.";
    // Classes added before dates were kept get them now; dates a class already has are left alone.
    const updates: ClassDates[] = existing.flatMap((campusClass) => {
      const dates = campusClass.schedule && !campusClass.schedule.startDate && !campusClass.schedule.endDate ? pastedDates.get(campusClass.schedule.crn) : undefined;
      return dates ? [{ classId: campusClass.id, ...dates }] : [];
    });
    if (updates.length === 0) {
      setStatus(found);
      return;
    }
    try {
      await services.addDates(updates);
      setStatus(`${found} Added the dates to ${updates.length} class${updates.length === 1 ? "" : "es"} you already had.`);
    } catch {
      setStatus(`${found} Couldn't save the dates to the classes you already had. Check your connection and paste again.`);
    }
  });

  addButton.addEventListener("click", async () => {
    const checked = [...results.querySelectorAll<HTMLInputElement>('input[type="checkbox"]:checked')];
    if (checked.length === 0) {
      setStatus("Check the sections you're in, then add them.");
      return;
    }
    const { id, label } = semester();
    const buildings = await services.catalog.buildings(id);
    const toAdd: NewClass[] = [];
    const skipped: string[] = [];
    for (const box of checked) {
      const group = found.find((candidate) => `${candidate.subject} ${candidate.number}` === box.dataset.course)!;
      const section = group.course.sections.find((candidate) => candidate.crn === box.value)!;
      const result = sectionToClasses({
        semester: label,
        subject: group.subject,
        number: group.number,
        course: group.course,
        section,
        buildings,
        dates: group.datesByCrn?.get(section.crn),
      });
      toAdd.push(...result.classes);
      skipped.push(...result.skipped);
    }
    addButton.disabled = true;
    try {
      if (toAdd.length) {
        await services.addClasses(toAdd);
      }
      const added = toAdd.length ? `Added ${toAdd.length} class${toAdd.length === 1 ? "" : "es"}.` : "Nothing was added.";
      setStatus([added, ...skipped].join(" "));
      show([]);
    } catch {
      setStatus("Couldn't add them. Check your connection and try again.");
    } finally {
      addButton.disabled = false;
    }
  });
}
