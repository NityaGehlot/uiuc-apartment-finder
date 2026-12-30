import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("every apartment's id uses only characters firestore.rules knows how to encode, so it can be reviewed and shortlisted", () => {
  const { buildings } = JSON.parse(readFileSync("public/data/apartment-buildings.json", "utf8")) as { buildings: { id: string }[] };
  expect(buildings.length).toBeGreaterThan(400);
  // The list in encoded() there, plus those encodeURIComponent leaves as they are.
  expect(buildings.map(({ id }) => id).filter((id) => !/^[A-Za-z0-9\-_.!~*'()% |;/:&,#+]+$/.test(id))).toEqual([]);
});
