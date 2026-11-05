// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { parseHiddenKinds, setUpMapFilter } from "../src/mapFilter.ts";

/** A stand-in for the browser's saved settings, so a test can "reload" with what was saved. */
class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

let storage: MemoryStorage;
beforeEach(() => {
  document.documentElement.innerHTML = readFileSync("index.html", "utf8");
  storage = new MemoryStorage();
});

const mapSection = () => document.querySelector<HTMLElement>("#map-section")!;
const toggle = (kind: string) => document.querySelector<HTMLButtonElement>(`#map-key .map-key__toggle[data-kind="${kind}"]`)!;
const showAll = () => document.querySelector<HTMLButtonElement>("#map-key-show-all")!;

describe("filtering the map with its key", () => {
  it("makes every row of the key a switch that starts on", () => {
    setUpMapFilter(storage);
    for (const kind of ["building", "address", "leased", "no-price", "class", "manual", "nearby"]) {
      expect(toggle(kind).getAttribute("aria-pressed")).toBe("true");
    }
    expect(showAll().hidden).toBe(true);
  });

  it("hides a kind of pin when its row is clicked, and brings it back on the next click", () => {
    setUpMapFilter(storage);
    toggle("leased").click();
    expect(mapSection().classList.contains("hide-pins-leased")).toBe(true);
    expect(toggle("leased").getAttribute("aria-pressed")).toBe("false");
    expect(mapSection().classList.contains("hide-pins-building")).toBe(false);

    toggle("leased").click();
    expect(mapSection().classList.contains("hide-pins-leased")).toBe(false);
    expect(toggle("leased").getAttribute("aria-pressed")).toBe("true");
  });

  it("offers Show all while anything is hidden, which turns every row back on", () => {
    setUpMapFilter(storage);
    toggle("nearby").click();
    toggle("address").click();
    expect(showAll().hidden).toBe(false);

    showAll().click();
    expect([...mapSection().classList].filter((name) => name.startsWith("hide-pins-"))).toEqual([]);
    expect(toggle("nearby").getAttribute("aria-pressed")).toBe("true");
    expect(showAll().hidden).toBe(true);
  });

  it("remembers what was hidden after a reload", () => {
    setUpMapFilter(storage);
    toggle("manual").click();

    document.documentElement.innerHTML = readFileSync("index.html", "utf8");
    setUpMapFilter(storage);
    expect(mapSection().classList.contains("hide-pins-manual")).toBe(true);
    expect(toggle("manual").getAttribute("aria-pressed")).toBe("false");
  });
});

describe("parseHiddenKinds", () => {
  it("ignores saved values it doesn't recognize", () => {
    expect(parseHiddenKinds('["leased","dragons"]')).toEqual(["leased"]);
    expect(parseHiddenKinds("not json")).toEqual([]);
    expect(parseHiddenKinds(null)).toEqual([]);
  });
});
