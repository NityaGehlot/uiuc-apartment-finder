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

/** Lower is better: names that start with what was typed, then named buildings, then address-only ones. */
function rank(typedWords: string[], building: ApartmentBuilding): number {
  const startsWithTyped = words(building.name).join(" ").startsWith(typedWords.join(" "));
  return (startsWithTyped ? 0 : 2) + (building.addressOnly ? 1 : 0);
}

/** The buildings matching what someone typed, best first. Empty until they type something. */
export function searchBuildings<T extends ApartmentBuilding>(query: string, buildings: T[]): T[] {
  const typedWords = words(query);
  if (typedWords.length === 0) {
    return [];
  }
  return buildings
    .filter((building) => matchesEveryWord(typedWords, building))
    .sort((a, b) => rank(typedWords, a) - rank(typedWords, b) || a.name.localeCompare(b.name))
    .slice(0, MAX_SEARCH_RESULTS);
}
