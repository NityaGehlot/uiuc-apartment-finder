import { describe, expect, it } from "vitest";
import { chooseInitialMap } from "../src/mapSwitcher.ts";

describe("chooseInitialMap", () => {
  it("opens the flat map by default", () => {
    expect(chooseInitialMap(null)).toBe("flat");
  });

  it("remembers that the user picked the 3D map", () => {
    expect(chooseInitialMap("threeD")).toBe("threeD");
  });

  it("ignores an old or unknown saved choice", () => {
    expect(chooseInitialMap("google")).toBe("flat");
  });
});
