import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("every apartment's id uses only characters firestore.rules knows how to encode, so it can be reviewed and shortlisted", () => {
  const { buildings } = JSON.parse(readFileSync("public/data/apartment-buildings.json", "utf8")) as { buildings: { id: string }[] };
  expect(buildings.length).toBeGreaterThan(400);
  // The list in encoded() there, plus those encodeURIComponent leaves as they are.
  expect(buildings.map(({ id }) => id).filter((id) => !/^[A-Za-z0-9\-_.!~*'()% |;/:&,#+]+$/.test(id))).toEqual([]);
});

it("every hand-entered detail belongs to a building on the map, so a misspelled name can't lose its website", () => {
  const { buildings } = JSON.parse(readFileSync("public/data/apartment-buildings.json", "utf8")) as { buildings: { name: string }[] };
  const details = JSON.parse(readFileSync("public/data/building-details.json", "utf8")) as { buildings: Record<string, unknown> };
  const names = new Set(buildings.map(({ name }) => name.toLowerCase()));
  expect(Object.keys(details.buildings).filter((name) => !names.has(name.toLowerCase()))).toEqual([]);
});

it("notes shown to visitors never include our own about how a link was checked", () => {
  const { buildings } = JSON.parse(readFileSync("public/data/building-details.json", "utf8")) as { buildings: Record<string, { notes?: string }> };
  const shown = Object.values(buildings).flatMap(({ notes }) => notes ?? []);
  expect(shown.filter((note) => /checked|confirmed|parked domain/i.test(note))).toEqual([]);
});
