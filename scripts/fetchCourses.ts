/**
 * Downloads each semester's courses, sections, meeting times, and buildings from UIUC Course Explorer's
 * public API (answers.uillinois.edu/88215), politely: one request a second, once per semester. Saves
 * them for the app in public/data/courses/: semesters.json, and per semester an index of subjects, one
 * small file per subject, crns.json (each CRN's course), and buildings.json, which matches Course
 * Explorer's building names to buildings on our map.
 * Run with: npm run fetch-courses                    (about 4 minutes a semester)
 *           npm run fetch-courses -- --match-only    (redo crns.json and buildings.json from the saved files)
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import type { CatalogCourse } from "../src/courseCatalog.ts";
import type { CampusBuilding } from "../src/myClasses.ts";
import { matchCampusBuilding, parseSubject } from "./courseExplorer.ts";

/** Newest first is the order students see them; the current semester comes first. */
const SEMESTERS = [
  { year: "2026", term: "fall" },
  { year: "2027", term: "spring" },
];
const API = "https://courses.illinois.edu/cisapp/explorer/schedule";
const PAUSE_MS = 1000;
const matchOnly = process.argv.includes("--match-only");

const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
const readJson = async <T>(path: string) => JSON.parse(await readFile(path, "utf8")) as T;

async function fetchText(url: string): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": "uiuc-apartment-finder (CS 124 student project)",
        },
      });
      if (response.ok) {
        return await response.text();
      }
      throw new Error(`HTTP ${response.status}`);
    } catch (error) {
      if (attempt === 3) {
        throw new Error(`${url}: ${(error as Error).message}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 5000 * attempt));
    }
  }
}

/** Downloads a semester's subjects into its folder; returns its name ("Fall 2026") and subjects. */
async function download(year: string, term: string, folder: string): Promise<{ label: string; subjects: { id: string; name: string }[] }> {
  const semesterXml = await fetchText(`${API}/${year}/${term}.xml`);
  const label = /<label>([^<]+)<\/label>/.exec(semesterXml)?.[1] ?? `${term} ${year}`;
  const subjects = [...semesterXml.matchAll(/<subject id="([^"]+)"[^>]*>([^<]*)<\/subject>/g)].map((found) => ({
    id: found[1],
    name: found[2].replace(/&amp;/g, "&"),
  }));
  await mkdir(folder, { recursive: true });
  console.log(`${label}: ${subjects.length} subjects`);
  for (const [index, subject] of subjects.entries()) {
    await pause();
    try {
      const courses = parseSubject(await fetchText(`${API}/${year}/${term}/${subject.id}.xml?mode=cascade`));
      await writeFile(`${folder}/${subject.id}.json`, JSON.stringify({ courses }) + "\n");
    } catch (error) {
      console.log(`  ${subject.id}: skipped (${(error as Error).message})`);
    }
    if ((index + 1) % 25 === 0) {
      console.log(`  ${index + 1} of ${subjects.length} subjects`);
    }
  }
  await writeFile(
    `${folder}/index.json`,
    JSON.stringify(
      {
        fetchedAt: new Date().toISOString(),
        source: "UIUC Course Explorer public API",
        semester: label,
        subjects,
      },
      null,
      2,
    ) + "\n",
  );
  return { label, subjects };
}

/** Writes crns.json and buildings.json from a semester's saved subject files, and reports buildings not on the map. */
async function summarize(folder: string, label: string, subjects: { id: string }[], campus: CampusBuilding[]): Promise<void> {
  const crns: Record<string, string> = {};
  const buildingNames = new Set<string>();
  let sectionCount = 0;
  for (const subject of subjects) {
    const file = await readJson<{ courses: Record<string, CatalogCourse> }>(`${folder}/${subject.id}.json`).catch(() => null);
    for (const [number, course] of Object.entries(file?.courses ?? {})) {
      for (const section of course.sections) {
        sectionCount++;
        crns[section.crn] = `${subject.id} ${number}`;
        for (const meeting of section.meetings) {
          if (meeting.building) {
            buildingNames.add(meeting.building);
          }
        }
      }
    }
  }
  const buildings: Record<string, { name: string; latitude: number; longitude: number } | null> = {};
  const unmatched: string[] = [];
  for (const name of [...buildingNames].sort()) {
    const match = matchCampusBuilding(name, campus);
    buildings[name] = match && {
      name: match.name,
      latitude: match.latitude,
      longitude: match.longitude,
    };
    if (!match) {
      unmatched.push(name);
    }
  }
  await writeFile(`${folder}/crns.json`, JSON.stringify({ crns }) + "\n");
  await writeFile(`${folder}/buildings.json`, JSON.stringify({ buildings }, null, 2) + "\n");
  console.log(`${label}: ${sectionCount} sections, ${buildingNames.size} buildings, ${unmatched.length} not found on the map:`);
  console.log(unmatched.map((name) => `  - ${name}`).join("\n"));
}

const { buildings: campus } = await readJson<{ buildings: CampusBuilding[] }>("public/data/campus-buildings.json");
const semesters: { id: string; label: string }[] = [];
for (const { year, term } of SEMESTERS) {
  const folder = `public/data/courses/${year}-${term}`;
  const { label, subjects } = matchOnly
    ? await readJson<{
        semester: string;
        subjects: { id: string; name: string }[];
      }>(`${folder}/index.json`).then((index) => ({
        label: index.semester,
        subjects: index.subjects,
      }))
    : await download(year, term, folder);
  await summarize(folder, label, subjects, campus);
  semesters.push({ id: `${year}-${term}`, label });
}
await writeFile("public/data/courses/semesters.json", JSON.stringify({ semesters }, null, 2) + "\n");
