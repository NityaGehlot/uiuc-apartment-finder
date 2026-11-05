import { describe, expect, it } from "vitest";
import {
  averageRating,
  formatReviewDate,
  googleReviewsUrl,
  MAX_REVIEW_LENGTH,
  MIN_REVIEW_LENGTH,
  redditSearchUrl,
  type Review,
  reviewDocumentId,
  sortReviews,
  starsText,
  validateReview,
} from "../src/reviews.ts";

const review = (rating: number, updatedAt: number, username = "NityaG"): Review => ({
  buildingId: "gregory place west|701 south gregory street, urbana",
  buildingKey: "x",
  uid: username,
  username,
  rating,
  text: "Quiet building, close to the Quad.",
  createdAt: updatedAt,
  updatedAt,
});

describe("validateReview", () => {
  it("needs a star rating and a few sentences", () => {
    expect(validateReview(4, "Quiet building, close to the Quad.")).toBeNull();
    expect(validateReview(0, "Quiet building, close to the Quad.")).toBe("Pick a star rating from 1 to 5.");
    expect(validateReview(6, "Quiet building, close to the Quad.")).toBe("Pick a star rating from 1 to 5.");
    expect(validateReview(4, "  ok  ")).toBe(`Write at least ${MIN_REVIEW_LENGTH} characters about living there.`);
    expect(validateReview(4, "a".repeat(MAX_REVIEW_LENGTH + 1))).toBe(`Reviews can be at most ${MAX_REVIEW_LENGTH.toLocaleString("en-US")} characters.`);
  });
});

describe("averageRating", () => {
  it("is the average to one decimal, with how many reviews", () => {
    expect(averageRating([review(4, 1), review(5, 2)])).toEqual({ average: 4.5, count: 2 });
    expect(averageRating([review(4, 1), review(4, 2), review(5, 3)])).toEqual({ average: 4.3, count: 3 });
    expect(averageRating([])).toBeNull();
  });
});

describe("sortReviews", () => {
  it("puts the newest first, counting edits", () => {
    expect(sortReviews([review(3, 10, "a"), review(5, 30, "b"), review(4, 20, "c")]).map((each) => each.username)).toEqual(["b", "c", "a"]);
  });
});

describe("starsText", () => {
  it("shows the rating as filled and empty stars", () => {
    expect(starsText(4)).toBe("★★★★☆");
    expect(starsText(1)).toBe("★☆☆☆☆");
  });
});

describe("reviewDocumentId", () => {
  it("is one per person per apartment, and safe for the database", () => {
    expect(reviewDocumentId("1008 S 4th|1008 south 4th street", "uid123")).toBe("1008%20S%204th%7C1008%20south%204th%20street__uid123");
    expect(reviewDocumentId("a/b", "uid123")).not.toContain("/");
  });
});

describe("formatReviewDate", () => {
  it("reads like 'Nov 5, 2026'", () => {
    expect(formatReviewDate(new Date(2026, 10, 5).getTime())).toBe("Nov 5, 2026");
  });
});

describe("links to reviews on other sites", () => {
  const building = { name: "Gregory Place West", address: "701 South Gregory Street, Urbana" };

  it("opens the apartment in Google Maps, where its reviews are", () => {
    expect(googleReviewsUrl(building)).toBe(
      "https://www.google.com/maps/search/?api=1&query=Gregory%20Place%20West%2C%20701%20South%20Gregory%20Street%2C%20Urbana",
    );
  });

  it("searches r/UIUC for the apartment", () => {
    expect(redditSearchUrl(building)).toBe("https://www.reddit.com/r/UIUC/search/?q=%22Gregory%20Place%20West%22&restrict_sr=1");
  });
});
