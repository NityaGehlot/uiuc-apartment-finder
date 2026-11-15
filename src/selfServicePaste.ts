/**
 * Reading the text copied from Self-Service's Schedule Details page, where each class looks like
 * "Calculus II | Mathematics 231 Section EDE | Class Begin: …" followed later by "CRN: 46882". The days
 * there are highlighted boxes that don't survive copying, so each class is looked up in Course Explorer.
 */
export interface PastedClass {
  subject?: string;
  number?: string;
  section?: string;
  crn?: string;
  /** "2026-08-24", from "Class Begin: 08/24/2026"; a class can run part of the semester. */
  startDate?: string;
  endDate?: string;
}

/** "08/24/2026" → "2026-08-24". */
function isoDate(slashed: string): string {
  const [month, day, year] = slashed.split("/");
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

/** The classes on a pasted Self-Service page, each with whatever of its subject, number, section, and CRN was there. */
export function parseSelfServicePage(text: string, subjects: { id: string; name: string }[]): PastedClass[] {
  const subjectByName = new Map(subjects.map((subject) => [subject.name.toLowerCase(), subject.id]));
  const found: PastedClass[] = [];
  for (const line of text.split(/\r?\n/)) {
    for (const part of line.split("|")) {
      const course = /^\s*(.+?)\s+(\d{3}[A-Z]?)\s+Section\s+(\S+)\s*$/i.exec(part);
      const subject = course && subjectByName.get(course[1].toLowerCase());
      if (course && subject) {
        found.push({
          subject,
          number: course[2].toUpperCase(),
          section: course[3].toUpperCase(),
        });
      }
    }
    // "Class Begin: 08/24/2026 | Class End: 12/09/2026", on the class's own line or one after it.
    const begin = /Class Begin\s*:\s*(\d{1,2}\/\d{1,2}\/\d{4})/i.exec(line);
    const end = /Class End\s*:\s*(\d{1,2}\/\d{1,2}\/\d{4})/i.exec(line);
    const latest = found.at(-1);
    if (latest && begin && !latest.startDate) {
      latest.startDate = isoDate(begin[1]);
    }
    if (latest && end && !latest.endDate) {
      latest.endDate = isoDate(end[1]);
    }
    const crn = /CRN\s*:?\s*(\d{5})/i.exec(line);
    if (crn) {
      // A CRN belongs to the class listed just above it, unless that one already has one.
      const last = found.at(-1);
      if (last && !last.crn && last.subject) {
        last.crn = crn[1];
      } else {
        found.push({ crn: crn[1] });
      }
    }
  }
  return found;
}
