import { describe, expect, it } from "vitest";
import { mapYieldsToPage } from "../src/mapScrolling.ts";

describe("mapYieldsToPage", () => {
  it("is false with a mouse or trackpad, so a plain scroll zooms the map on every screen", () => {
    // My Classes is taller than the window (Your week is below the map).
    expect(mapYieldsToPage({ pageHeight: 1400, windowHeight: 860, touchScreen: false })).toBe(false);
    expect(mapYieldsToPage({ pageHeight: 860, windowHeight: 860, touchScreen: false })).toBe(false);
  });

  it("is true on a phone with more page below, so one finger moves the page and can't get stuck on the map", () => {
    expect(mapYieldsToPage({ pageHeight: 1400, windowHeight: 812, touchScreen: true })).toBe(true);
  });

  it("is false on a phone when everything fits", () => {
    expect(mapYieldsToPage({ pageHeight: 812, windowHeight: 812, touchScreen: true })).toBe(false);
    // A pixel or two from rounding isn't a page to scroll.
    expect(mapYieldsToPage({ pageHeight: 814, windowHeight: 812, touchScreen: true })).toBe(false);
  });
});
