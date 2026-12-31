import { describe, expect, it } from "vitest";
import { validateProfile } from "../src/accounts.ts";
import { countCharacters, isTooLong } from "../src/characters.ts";
import { MAX_MESSAGE_LENGTH, validateMessage } from "../src/chat.ts";
import { validateClass } from "../src/myClasses.ts";
import { MAX_REVIEW_LENGTH, MIN_REVIEW_LENGTH, validateReview } from "../src/reviews.ts";
import { validateGroupName } from "../src/roommates.ts";

const FAMILY = "👨‍👩‍👧‍👦";
const ENGLAND = "🏴󠁧󠁢󠁥󠁮󠁧󠁿";
const siebel = { name: "Siebel Center", latitude: 40.1138, longitude: -88.2249 } as Parameters<typeof validateClass>[1];

describe("counting characters the way people do", () => {
  it("counts an emoji as one, even a family, a flag, or a skin tone", () => {
    for (const emoji of ["🏠", FAMILY, "🇺🇸", ENGLAND, "👍🏽", "❤️"]) {
      expect(countCharacters(emoji)).toBe(1);
    }
    expect(countCharacters("Home 🏠!")).toBe(7);
    expect(countCharacters("café")).toBe(4);
  });

  it("still refuses one endless character, which would fill the database", () => {
    expect(isTooLong(`a${"\u0301".repeat(5000)}`, 40)).toBe(true);
  });
});

describe("every limit allows that many emoji, and not one more", () => {
  it.each<[string, number, (text: string) => string | null]>([
    ["group names", 40, validateGroupName],
    ["class names", 40, (text) => validateClass(text, siebel)],
    ["people's names", 50, (text) => validateProfile(text, "nitya")],
    ["messages", MAX_MESSAGE_LENGTH, validateMessage],
    ["reviews", MAX_REVIEW_LENGTH, (text) => validateReview(5, text)],
  ])("%s", (_, limit, problemWith) => {
    for (const each of ["🏠", FAMILY, ENGLAND, "x"]) {
      expect(problemWith(each.repeat(limit))).toBeNull();
      expect(problemWith(each.repeat(limit + 1))).toMatch(/at most/);
    }
  });

  it("and a review still needs 10 of them", () => {
    expect(validateReview(5, "🏠".repeat(MIN_REVIEW_LENGTH - 1))).toMatch(/at least 10/);
  });
});
