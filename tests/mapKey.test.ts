// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => {
  document.documentElement.innerHTML = readFileSync("index.html", "utf8");
});

const rows = () => [...document.querySelectorAll<HTMLElement>("#map-key .map-key__row")];

describe("the map key", () => {
  it("is a labeled table-like key with one row for each kind of pin on the map", () => {
    expect(document.querySelector("#map-key")?.getAttribute("aria-label")).toBe("Map key");
    const kinds = rows().map((row) => row.querySelector<HTMLElement>(".map-key__dot")?.dataset.kind);
    expect(kinds).toEqual(["walk-green", "walk-orange", "walk-red", "walk-darkred", "building", "address", "leased", "no-price", "class", "saved", "manual", "nearby"]);
  });

  it("gives every row a dot, a name, and a note saying when you'll see it", () => {
    for (const row of rows()) {
      expect(row.querySelector(".map-key__dot")).not.toBeNull();
      expect(row.querySelector(".map-key__name")?.textContent?.trim()).not.toBe("");
      expect(row.querySelector(".map-key__note")?.textContent?.trim()).not.toBe("");
    }
  });
});

describe("where the filter and key sit", () => {
  it("puts the filters in the side panel's Search tab, and the key directly below the map", () => {
    const mapLayout = document.querySelector("#map-section .map-layout")!;
    expect(document.querySelector("#sidebar-search #needs-form")).not.toBeNull();
    expect(mapLayout.nextElementSibling?.id).toBe("map-key");
  });
});
