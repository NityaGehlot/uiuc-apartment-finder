// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type ClassDates, setUpClassFinder } from "../src/classFinder.ts";
import { type CatalogCourse, createCourseCatalog, type NewClass } from "../src/courseCatalog.ts";
import type { CampusClass } from "../src/myClasses.ts";

const calculus: CatalogCourse = {
  title: "Calculus II",
  sections: [
    {
      crn: "46897",
      section: "EL2",
      meetings: [
        {
          type: "Lecture",
          days: "MWF",
          start: "10:00",
          end: "10:50",
          building: "Wohlers Hall",
          room: "141",
        },
      ],
    },
    {
      crn: "46882",
      section: "EDE",
      meetings: [
        {
          type: "Discussion/Recitation",
          days: "TR",
          start: "10:00",
          end: "10:50",
          building: "Armory",
          room: "144",
        },
      ],
    },
  ],
};

/** The downloaded files the finder reads, as a stand-in. */
const files: Record<string, unknown> = {
  "courses/semesters.json": {
    semesters: [
      { id: "2026-fall", label: "Fall 2026" },
      { id: "2027-spring", label: "Spring 2027" },
    ],
  },
  "courses/2026-fall/index.json": {
    subjects: [
      { id: "MATH", name: "Mathematics" },
      { id: "CS", name: "Computer Science" },
    ],
  },
  "courses/2026-fall/MATH.json": { courses: { "231": calculus } },
  "courses/2026-fall/crns.json": {
    crns: { "46882": "MATH 231", "46897": "MATH 231" },
  },
  "courses/2026-fall/buildings.json": {
    buildings: {
      "Wohlers Hall": {
        name: "Wohlers Hall",
        latitude: 40.104,
        longitude: -88.227,
      },
      Armory: { name: "Armory", latitude: 40.104, longitude: -88.236 },
    },
  },
};

let added: NewClass[];
let existing: CampusClass[];
let datesAdded: ClassDates[];
let root: HTMLElement;

beforeEach(() => {
  document.body.innerHTML = `<div id="finder"></div>`;
  root = document.querySelector("#finder")!;
  added = [];
  existing = [];
  datesAdded = [];
  const catalog = createCourseCatalog(async (fileName) => {
    if (!(fileName in files)) {
      throw new Error(`${fileName}: HTTP 404`);
    }
    return files[fileName];
  });
  setUpClassFinder(root, {
    catalog,
    classes: () => existing,
    addClasses: vi.fn(async (classes: NewClass[]) => void added.push(...classes)),
    addDates: vi.fn(async (updates: ClassDates[]) => void datesAdded.push(...updates)),
  });
});

const search = async (text: string) => {
  root.querySelector<HTMLInputElement>('input[name="course"]')!.value = text;
  root.querySelector<HTMLFormElement>(".class-finder__search")!.requestSubmit();
  await vi.waitFor(() => expect(root.querySelector(".class-finder__status")!.textContent).not.toBe("Looking it up…"));
};
const choices = () => [...root.querySelectorAll<HTMLLabelElement>(".class-finder__choice")];
const status = () => root.querySelector(".class-finder__status")!.textContent;

describe("finding a class by course", () => {
  it("lists the course's sections with their days, times, and places", async () => {
    await vi.waitFor(() => expect(root.querySelectorAll("select option").length).toBe(2));
    await search("math 231");
    expect(root.querySelector(".class-finder__course")!.textContent).toBe("MATH 231 · Calculus II");
    expect(choices().map((choice) => choice.textContent)).toEqual([
      "EL2 · Lecture · MWF 10:00–10:50 AM · Wohlers Hall 141",
      "EDE · Discussion/Recitation · TR 10:00–10:50 AM · Armory 144",
    ]);
  });

  it("adds the sections you check, with their buildings and schedules", async () => {
    await search("MATH 231");
    choices().forEach((choice) => (choice.querySelector("input")!.checked = true));
    root.querySelector<HTMLButtonElement>(".class-finder__add")!.click();
    await vi.waitFor(() => expect(status()).toBe("Added 2 classes."));
    expect(added.map((each) => `${each.name} ${each.schedule.section} · ${each.building.name}`)).toEqual([
      "MATH 231 EL2 · Wohlers Hall",
      "MATH 231 EDE · Armory",
    ]);
  });

  it("asks you to check a section before adding", async () => {
    await search("MATH 231");
    root.querySelector<HTMLButtonElement>(".class-finder__add")!.click();
    expect(status()).toBe("Check the sections you're in, then add them.");
    expect(added).toEqual([]);
  });

  it("finds a section straight from its CRN, already checked", async () => {
    await search("46882");
    expect(choices()).toHaveLength(2);
    expect(choices().map((choice) => choice.querySelector("input")!.checked)).toEqual([false, true]);
  });

  it("scrolls a CRN's section into view, since a course can have dozens of sections", async () => {
    const scrolled = vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(function (this: HTMLElement) {
      scrolledTo.push(this.textContent ?? "");
    });
    const scrolledTo: string[] = [];
    await search("46882");
    expect(scrolledTo).toEqual(["EDE · Discussion/Recitation · TR 10:00–10:50 AM · Armory 144"]);
    scrolled.mockRestore();
  });

  it("says when a course or CRN isn't offered that semester", async () => {
    await search("MATH 999");
    expect(status()).toBe("MATH 999 isn't offered in Fall 2026. Check the number, or pick another semester.");
    await search("12345");
    expect(status()).toBe("No class has CRN 12345 in Fall 2026.");
  });

  it("checks the section typed after the course", async () => {
    await search("math 231 ede");
    const checked = [...root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]:checked')].map((box) => box.value);
    expect(checked).toEqual(["46882"]);
    expect(status()).toBe("Here's that section. Check any others you're in too, like its lecture or lab.");
  });

  it("shows the course's sections when the one typed doesn't exist", async () => {
    await search("MATH 231 ZZ9");
    expect(root.querySelectorAll('input[type="checkbox"]')).toHaveLength(2);
    expect(root.querySelectorAll('input[type="checkbox"]:checked')).toHaveLength(0);
    expect(status()).toBe("MATH 231 has no section ZZ9 in Fall 2026. Check the sections you're in.");
  });

  it("explains how to type a course", async () => {
    await search("calc");
    expect(status()).toBe('Type a course like "MATH 231" or a 5-digit CRN like 46882.');
  });

  it("says a section you already have is already added", async () => {
    existing = [
      {
        id: "x",
        name: "MATH 231",
        buildingName: "Armory",
        latitude: 40.104,
        longitude: -88.236,
        addedAt: 1,
        schedule: {
          title: "Calculus II",
          section: "EDE",
          crn: "46882",
          type: "Discussion/Recitation",
          days: "TR",
          start: "10:00",
          end: "10:50",
          room: "144",
          semester: "Fall 2026",
        },
      },
    ];
    await search("MATH 231");
    const ede = choices()[1].querySelector("input")!;
    expect(ede.disabled).toBe(true);
    expect(choices()[1].textContent).toContain("(already added)");
  });
});

describe("pasting your Self-Service schedule", () => {
  it("explains step by step how to get to the Schedule Details page", () => {
    const steps = [...root.querySelectorAll(".class-finder__steps li")].map((step) => step.textContent);
    expect(steps).toEqual([
      "Go to Illinois Self-Service (opens in a new tab).",
      "In the Student Services box, click Class Registration.",
      "Click View Class Schedules.",
      "Click the Schedule Details button in the bottom half of the screen.",
      "Select all your classes there, copy them, and paste them below.",
    ]);
    const link = root.querySelector<HTMLAnchorElement>(".class-finder__steps a")!;
    expect(link.href).toBe("https://experience.elluciancloud.com/illinois/");
    expect(link.target).toBe("_blank");
    expect(link.rel).toBe("noopener noreferrer");
  });

  it("finds every class on the page, checked and ready to add", async () => {
    root.querySelector<HTMLTextAreaElement>('textarea[name="pasted"]')!.value =
      "Calculus II | Mathematics 231 Section EDE | Class Begin: 08/24/2026\nCRN: 46882\nCalculus II | Mathematics 231 Section EL2 | Class Begin: 08/24/2026\nCRN: 46897";
    root.querySelector<HTMLFormElement>(".class-finder__paste")!.requestSubmit();
    await vi.waitFor(() => expect(status()).toBe("Found 2 classes on your schedule. Uncheck any you don't want, then add them."));
    // Listed in the course's own section order, the same as a search shows them.
    expect(choices().map((choice) => [choice.textContent?.slice(0, 3), choice.querySelector("input")!.checked])).toEqual([
      ["EL2", true],
      ["EDE", true],
    ]);
  });

  it("adds pasted classes with the dates they begin and end", async () => {
    root.querySelector<HTMLTextAreaElement>('textarea[name="pasted"]')!.value =
      "Calculus II | Mathematics 231 Section EDE | Class Begin: 08/24/2026 | Class End: 12/09/2026\nCRN: 46882";
    root.querySelector<HTMLFormElement>(".class-finder__paste")!.requestSubmit();
    await vi.waitFor(() => expect(status()).toBe("Found 1 class on your schedule. Uncheck any you don't want, then add them."));
    root.querySelector<HTMLButtonElement>(".class-finder__add")!.click();
    await vi.waitFor(() => expect(added).toHaveLength(1));
    expect(added[0].schedule).toMatchObject({ section: "EDE", startDate: "2026-08-24", endDate: "2026-12-09" });
  });

  it("fills in the dates on classes you already have when you paste again", async () => {
    existing = [
      {
        id: "x",
        name: "MATH 231",
        buildingName: "Armory",
        latitude: 40.104,
        longitude: -88.236,
        addedAt: 1,
        schedule: { title: "Calculus II", section: "EDE", crn: "46882", type: "Discussion/Recitation", days: "TR", start: "10:00", end: "10:50", room: "144", semester: "Fall 2026" },
      },
    ];
    root.querySelector<HTMLTextAreaElement>('textarea[name="pasted"]')!.value =
      "Calculus II | Mathematics 231 Section EDE | Class Begin: 08/24/2026 | Class End: 12/09/2026\nCRN: 46882";
    root.querySelector<HTMLFormElement>(".class-finder__paste")!.requestSubmit();
    await vi.waitFor(() =>
      expect(status()).toBe("Every class on your schedule is already added. Added the dates to 1 class you already had."),
    );
    expect(datesAdded).toEqual([{ classId: "x", startDate: "2026-08-24", endDate: "2026-12-09" }]);
  });

  it("doesn't rewrite dates a class already has", async () => {
    existing = [
      {
        id: "x",
        name: "MATH 231",
        buildingName: "Armory",
        latitude: 40.104,
        longitude: -88.236,
        addedAt: 1,
        schedule: { title: "Calculus II", section: "EDE", crn: "46882", type: "Discussion/Recitation", days: "TR", start: "10:00", end: "10:50", room: "144", semester: "Fall 2026", startDate: "2026-08-24", endDate: "2026-12-09" },
      },
    ];
    root.querySelector<HTMLTextAreaElement>('textarea[name="pasted"]')!.value =
      "Calculus II | Mathematics 231 Section EDE | Class Begin: 08/24/2026 | Class End: 12/09/2026\nCRN: 46882";
    root.querySelector<HTMLFormElement>(".class-finder__paste")!.requestSubmit();
    await vi.waitFor(() => expect(status()).toBe("Every class on your schedule is already added."));
    expect(datesAdded).toEqual([]);
  });

  it("lists only the sections on your schedule, not every section of the course", async () => {
    root.querySelector<HTMLTextAreaElement>('textarea[name="pasted"]')!.value = "Calculus II | Mathematics 231 Section EDE | Class Begin: 08/24/2026\nCRN: 46882";
    root.querySelector<HTMLFormElement>(".class-finder__paste")!.requestSubmit();
    await vi.waitFor(() => expect(status()).toBe("Found 1 class on your schedule. Uncheck any you don't want, then add them."));
    expect(choices().map((choice) => choice.textContent)).toEqual(["EDE · Discussion/Recitation · TR 10:00–10:50 AM · Armory 144"]);
  });

  it("counts a class once when the page was pasted twice", async () => {
    const page = "Calculus II | Mathematics 231 Section EDE | Class Begin: 08/24/2026\nCRN: 46882\n";
    root.querySelector<HTMLTextAreaElement>('textarea[name="pasted"]')!.value = page + page;
    root.querySelector<HTMLFormElement>(".class-finder__paste")!.requestSubmit();
    await vi.waitFor(() => expect(status()).toBe("Found 1 class on your schedule. Uncheck any you don't want, then add them."));
    expect(choices()).toHaveLength(1);
  });

  it("says when nothing on the page looks like a class", async () => {
    root.querySelector<HTMLTextAreaElement>('textarea[name="pasted"]')!.value = "hello";
    root.querySelector<HTMLFormElement>(".class-finder__paste")!.requestSubmit();
    await vi.waitFor(() =>
      expect(status()).toBe("Couldn't find any classes in that. Copy the whole Schedule Details page from Self-Service, including the CRNs."),
    );
  });
});
