/**
 * Reading UIUC Course Explorer's schedule data (courses.illinois.edu/cisapp, the university's public
 * API: answers.uillinois.edu/88215) and matching its short building names to the buildings on our map.
 */
import type { CatalogCourse as Course, CatalogMeeting as Meeting, CatalogSection as Section } from "../src/courseCatalog.ts";
import type { CampusBuilding } from "../src/myClasses.ts";

const decode = (text: string) =>
  text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();

const tag = (xml: string, name: string): string | null => {
  const found = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`).exec(xml);
  return found ? decode(found[1]) : null;
};

const blocks = (xml: string, name: string): { attributes: string; body: string }[] =>
  [...xml.matchAll(new RegExp(`<${name}(\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "g"))].map((found) => ({ attributes: found[1] ?? "", body: found[2] }));

/** "01:00PM" → "13:00"; null for "ARRANGED" or anything that isn't a time. */
function time24(value: string | null): string | null {
  const found = value && /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(value);
  if (!found) {
    return null;
  }
  let hour = Number(found[1]) % 12;
  if (found[3].toUpperCase() === "PM") {
    hour += 12;
  }
  return `${String(hour).padStart(2, "0")}:${found[2]}`;
}

const NO_PLACE = /^(n\.a\.|location pending|arranged|tba|online)$/i;

/** One subject's courses, by course number, from Course Explorer's "mode=cascade" answer. */
export function parseSubject(xml: string): Record<string, Course> {
  const courses: Record<string, Course> = {};
  for (const course of blocks(xml, "cascadingCourse")) {
    const number = /id="[A-Z]+ ([^"]+)"/.exec(course.attributes)?.[1];
    if (!number) {
      continue;
    }
    const sections = blocks(course.body, "detailedSection").map((section): Section => {
      const meetings = blocks(section.body, "meeting").map((meeting): Meeting => {
        const days = (tag(meeting.body, "daysOfTheWeek") ?? "").replace(/\s+/g, "");
        const building = tag(meeting.body, "buildingName");
        const hasPlace = building !== null && !NO_PLACE.test(building);
        return {
          type: tag(meeting.body, "type") ?? "",
          days: /^[MTWRFSU]+$/.test(days) ? days : "",
          start: time24(tag(meeting.body, "start")),
          end: time24(tag(meeting.body, "end")),
          building: hasPlace ? building : null,
          room: hasPlace ? tag(meeting.body, "roomNumber") : null,
        };
      });
      return {
        crn: /id="(\d+)"/.exec(section.attributes)?.[1] ?? "",
        section: tag(section.body, "sectionNumber") ?? "",
        meetings,
      };
    });
    courses[number] = { title: tag(course.body, "label") ?? "", sections };
  }
  return courses;
}

/** Course Explorer's shortenings, spelled out the way the map names buildings. */
const SPELLED_OUT: Record<string, string> = {
  comp: "computer",
  sci: "science",
  mech: "mechanical",
  engr: "engineering",
  eng: "engineering",
  bldg: "building",
  bld: "building",
  lab: "laboratory",
  ling: "linguistics",
  admin: "administration",
  ctr: "center",
  fac: "facility",
  perf: "performing",
  suprcomp: "supercomputing",
  appl: "applications",
  nat: "national",
  inst: "institute",
  gov: "government",
  envir: "environmental",
  vet: "veterinary",
  med: "medicine",
  lib: "library",
  info: "information",
  sch: "school",
  lng: "lounge",
  // "Res" is usually "Research" (National Soybean Res Ctr); "Student Dining & Res Program" is matched by hand.
  res: "research",
  "&": "and",
};

/** Names too short, general, or renamed to match by words, mapped by hand to the map's building. */
const BY_HAND: Record<string, string> = {
  library: "Main Library",
  "law building": "University of Illinois College of Law",
  "aces lib, info & alum ctr": "Funk Library",
  "sch of info sciences bldg": "Graduate School of Library and Information Science",
  "allen residence hall": "Allen Hall",
  "chemical and life sci lab": "Chemical & Life Sciences Building A",
  "student dining & res program": "Student Dining and Residential Programs (SDRP)",
  "art-east annex, studio 2": "Art Annex Studio 2",
};

/** Words that don't tell buildings apart ("…Bldg" vs "…Laboratory"), left out when comparing by words. */
const FILLER = new Set(["building", "laboratory", "of", "the", "and", "for"]);

/** The words that matter, singular: "Lincoln Avenue Residence Halls" → lincoln, avenue, residence, hall. */
const coreWords = (name: string) =>
  name
    .split(" ")
    .filter((word) => !FILLER.has(word))
    .map((word) => (word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word));

const words = (name: string) =>
  name
    .toLowerCase()
    .replace(/&/g, " & ")
    .replace(/[^a-z0-9& ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => SPELLED_OUT[word] ?? word);

/**
 * The map building a Course Explorer building name means: the same name once shortenings are spelled
 * out, else a map name that starts with it ("Loomis Laboratory" → "…of Physics"), else the shortest map
 * name containing all its important words ("Newmark Civil Engineering Bldg" → "…Laboratory"). Null for
 * online, arranged, or pending locations, or no match.
 */
export function matchCampusBuilding(courseExplorerName: string, campus: CampusBuilding[]): CampusBuilding | null {
  if (NO_PLACE.test(courseExplorerName.trim())) {
    return null;
  }
  const byHand = BY_HAND[courseExplorerName.trim().toLowerCase()];
  if (byHand) {
    return campus.find((building) => building.name === byHand) ?? null;
  }
  const wanted = words(courseExplorerName).join(" ");
  const candidates = campus.map((building) => ({
    building,
    name: words(building.name).join(" "),
  }));
  const shortest = (list: typeof candidates) => list.sort((a, b) => a.name.length - b.name.length)[0]?.building ?? null;
  return (
    candidates.find((candidate) => candidate.name === wanted)?.building ??
    shortest(candidates.filter((candidate) => candidate.name.startsWith(`${wanted} `))) ??
    shortest(
      candidates.filter((candidate) => {
        const have = new Set(coreWords(candidate.name));
        const need = coreWords(wanted);
        return need.length > 0 && need.every((word) => have.has(word));
      }),
    ) ??
    null
  );
}
