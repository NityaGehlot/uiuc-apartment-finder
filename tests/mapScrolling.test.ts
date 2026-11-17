import { describe, expect, it } from "vitest";
import { pageScrolls } from "../src/mapScrolling.ts";

describe("pageScrolls", () => {
  it("is true when there's more page below the window, so scrolling over the map moves the page", () => {
    expect(pageScrolls(1400, 860)).toBe(true);
  });

  it("is false when everything fits, so the scroll wheel can zoom the map as usual", () => {
    expect(pageScrolls(860, 860)).toBe(false);
    // A pixel or two from rounding isn't a page to scroll.
    expect(pageScrolls(862, 860)).toBe(false);
  });
});
