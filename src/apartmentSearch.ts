import type { ApartmentBuilding } from "./apartmentBuilding.ts";

export const MAX_SEARCH_RESULTS = 8;

/** Different ways of writing the same word in an address, so "S Fifth St" finds "South 5th Street". */
const SAME_WORD: Record<string, string> = {
  north: "n",
  south: "s",
  east: "e",
  west: "w",
  street: "st",
  avenue: "ave",
  drive: "dr",
  road: "rd",
  boulevard: "blvd",
  court: "ct",
  place: "pl",
  lane: "ln",
  first: "1st",
  second: "2nd",
  third: "3rd",
  fourth: "4th",
  fifth: "5th",
  sixth: "6th",
  seventh: "7th",
  eighth: "8th",
  ninth: "9th",
};

function words(text: string): string[] {
  return text.toLowerCase().replace(/[.,#'’]/g, "").split(/[^a-z0-9]+/).filter(Boolean);
}

/** A word and its usual short form, so a half-typed "fif" and a typed "5th" both find "Fifth". */
function wordForms(word: string): string[] {
  return SAME_WORD[word] ? [word, SAME_WORD[word]] : [word];
}

/** True when every word typed starts some word of the building's name or address. */
function matchesEveryWord(typedWords: string[], building: ApartmentBuilding): boolean {
  const buildingWords = words(`${building.name} ${building.address}`).flatMap(wordForms);
  return typedWords.every((typed) => wordForms(typed).some((form) => buildingWords.some((word) => word.startsWith(form))));
}

/** Whether the name starts with what was typed once spaces are ignored: "Seven 07" and "Seven07". */
function matchesWithoutSpaces(typedWords: string[], building: ApartmentBuilding): boolean {
  return words(building.name).join("").startsWith(typedWords.join(""));
}

/** Words people add that a building's name may not have, like the "the" in "the hub". */
const EXTRA_WORDS = new Set(["the", "at", "apartment", "apartments", "apt", "apts"]);

/** How many letters may be wrong in a typed word: none in a short one, where a guess could be any word. */
function allowedTypos(word: string): number {
  return word.length < 4 ? 0 : word.length < 8 ? 1 : 2;
}

const digitsOf = (text: string) => text.replace(/[^0-9]/g, "");

/**
 * How many letters must be added, dropped, changed, or swapped with their neighbor to turn what was typed
 * into the start of this word. Infinity when the first letter or any number differs, since those aren't typos.
 */
function typosToStartOf(typed: string, word: string): number {
  if (typed[0] !== word[0]) {
    return Infinity;
  }
  // rows[i][j] is the fewest changes between the first i letters typed and the first j letters of the word.
  const rows = [Array.from({ length: word.length + 1 }, (_, column) => column)];
  for (let i = 1; i <= typed.length; i++) {
    rows.push([i]);
    for (let j = 1; j <= word.length; j++) {
      const changed = rows[i - 1][j - 1] + (typed[i - 1] === word[j - 1] ? 0 : 1);
      const swapped = i > 1 && j > 1 && typed[i - 1] === word[j - 2] && typed[i - 2] === word[j - 1] ? rows[i - 2][j - 2] + 1 : Infinity;
      rows[i].push(Math.min(changed, swapped, rows[i - 1][j] + 1, rows[i][j - 1] + 1));
    }
  }
  return Math.min(...rows[typed.length].filter((_, length) => digitsOf(word.slice(0, length)) === digitsOf(typed)));
}

/** The typos in what was typed if this is the building meant, or Infinity when it's too different. */
function countTypos(typedWords: string[], building: ApartmentBuilding): number {
  const buildingWords = words(`${building.name} ${building.address}`).flatMap(wordForms);
  const closest = (typed: string, candidates: string[]) => {
    const typos = Math.min(...candidates.map((word) => typosToStartOf(typed, word)));
    return typos <= allowedTypos(typed) ? typos : Infinity;
  };
  const wordByWord = typedWords.reduce((total, typed) => total + Math.min(...wordForms(typed).map((form) => closest(form, buildingWords))), 0);
  return Math.min(wordByWord, closest(typedWords.join(""), [words(building.name).join("")]));
}

/** Lower is better: names that start with what was typed, then named buildings, then address-only ones. */
function rank(typedWords: string[], building: ApartmentBuilding): number {
  const startsWithTyped = words(building.name).join(" ").startsWith(typedWords.join(" "));
  return (startsWithTyped ? 0 : 2) + (building.addressOnly ? 1 : 0);
}

/**
 * The buildings matching what someone typed, best first. Empty until they type something. When nothing
 * matches as typed, it tries again without extra words, then (unless `guess` is false) allowing for typos.
 */
export function searchBuildings<T extends ApartmentBuilding>(query: string, buildings: T[], { guess = true } = {}): T[] {
  const typedWords = words(query);
  if (typedWords.length === 0) {
    return [];
  }
  const mainWords = typedWords.filter((word) => !EXTRA_WORDS.has(word));
  const matching = (wanted: string[]) => buildings.filter((building) => matchesEveryWord(wanted, building) || matchesWithoutSpaces(wanted, building));
  const best = (matches: T[], wanted: string[]) =>
    matches.sort((a, b) => rank(wanted, a) - rank(wanted, b) || a.name.localeCompare(b.name)).slice(0, MAX_SEARCH_RESULTS);

  const asTyped = matching(typedWords);
  if (asTyped.length > 0 || mainWords.length === 0) {
    return best(asTyped, typedWords);
  }
  const withoutExtras = matching(mainWords);
  if (withoutExtras.length > 0 || !guess) {
    return best(withoutExtras, mainWords);
  }
  const typos = new Map(buildings.map((building) => [building, countTypos(mainWords, building)]));
  const fewest = Math.min(...typos.values());
  return fewest === Infinity ? [] : best(buildings.filter((building) => typos.get(building) === fewest), mainWords);
}
