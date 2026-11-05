// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { MAIN_QUAD } from "../src/distance.ts";
import { buildBuildingPin, markPinWalk } from "../src/mapView.ts";
import type { CampusClass } from "../src/myClasses.ts";
import { setUpWalkColors, walkBand, walkMinutesByBuilding } from "../src/walkColors.ts";

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

function building(name: string, blocksNorth: number): BuildingWithDetails {
  return {
    id: name.toLowerCase(),
    name,
    addressOnly: false,
    address: "",
    latitude: MAIN_QUAD.latitude + blocksNorth * 0.001,
    longitude: MAIN_QUAD.longitude,
    website: null,
    landlord: null,
    floors: null,
    details: {},
  };
}

const quadClass: CampusClass = { id: "c1", name: "CS 124", buildingName: "Foellinger", latitude: MAIN_QUAD.latitude, longitude: MAIN_QUAD.longitude, addedAt: 1 };

describe("walkBand: Google Maps' traffic colors, with campus walking cutoffs", () => {
  it("is green up to 10 minutes, orange to 15, red to 25, and dark red beyond", () => {
    expect([0, 10, 11, 15, 16, 25, 26, 60].map(walkBand)).toEqual(["green", "green", "orange", "orange", "red", "red", "darkred", "darkred"]);
  });
});

describe("walkMinutesByBuilding", () => {
  it("is each building's average walk to the person's classes", () => {
    const minutes = walkMinutesByBuilding([building("Near", 1), building("Far", 20)], [quadClass]);
    expect(minutes.get("near")).toBe(2);
    expect(minutes.get("far")).toBe(36);
  });

  it("is empty without classes, since there's nothing to walk to", () => {
    expect(walkMinutesByBuilding([building("Near", 1)], []).size).toBe(0);
  });
});

describe("a building pin colored by walk", () => {
  it("gets its band and says the walk on hover, and goes back to normal when colors are off", () => {
    const pin = buildBuildingPin(building("Gregory Place West", 4));
    markPinWalk(pin, 8);
    expect(pin.dataset.walk).toBe("green");
    expect(pin.title).toBe("Gregory Place West · 8 min avg walk to your classes");
    expect(pin.getAttribute("aria-label")).toBe(pin.title);

    markPinWalk(pin, 30);
    expect(pin.dataset.walk).toBe("darkred");

    markPinWalk(pin, undefined);
    expect(pin.dataset.walk).toBeUndefined();
    expect(pin.title).toBe("Gregory Place West");
  });
});

describe("the 'Color pins by walk to my classes' switch", () => {
  let storage: MemoryStorage;
  beforeEach(() => {
    document.documentElement.innerHTML = readFileSync("index.html", "utf8");
    storage = new MemoryStorage();
  });

  const toggle = () => document.querySelector<HTMLInputElement>("#walk-colors-toggle")!;
  const hint = () => document.querySelector<HTMLElement>("#walk-colors-hint")!;
  const keyRow = (kind: string) => document.querySelector(`#map-key .map-key__dot[data-kind="${kind}"]`)!.closest("li")!;
  const turnOn = () => {
    toggle().checked = true;
    toggle().dispatchEvent(new Event("change", { bubbles: true }));
  };

  it("is grayed out with a pointer to My classes until classes are added", () => {
    const walkColors = setUpWalkColors({ storage, onChange: () => {} });
    expect(toggle().disabled).toBe(true);
    expect(hint().hidden).toBe(false);
    expect(hint().textContent).toMatch(/Add your classes first/);
    walkColors.setClassesAvailable(true);
    expect(toggle().disabled).toBe(false);
    expect(hint().hidden).toBe(true);
  });

  it("turns the colors on, and swaps the key to the four walk colors", () => {
    storage.setItem("colorPinsByWalk", "off");
    const onChange = vi.fn();
    const walkColors = setUpWalkColors({ storage, onChange });
    walkColors.setClassesAvailable(true);
    expect(keyRow("walk-green").hidden).toBe(true);

    turnOn();
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(walkColors.isOn()).toBe(true);
    for (const kind of ["walk-green", "walk-orange", "walk-red", "walk-darkred"]) {
      expect(keyRow(kind).hidden).toBe(false);
    }
    expect(keyRow("building").hidden).toBe(true);
    expect(keyRow("address").hidden).toBe(true);
    expect(keyRow("leased").hidden).toBe(false);
    expect(keyRow("manual").hidden).toBe(false);
    expect(keyRow("walk-orange").textContent).toMatch(/11–15 min/);
  });

  it("remembers the choice after a reload, but only colors once classes are there", () => {
    const first = setUpWalkColors({ storage, onChange: () => {} });
    first.setClassesAvailable(true);
    turnOn();

    document.documentElement.innerHTML = readFileSync("index.html", "utf8");
    const onChange = vi.fn();
    const second = setUpWalkColors({ storage, onChange });
    expect(toggle().checked).toBe(true);
    expect(second.isOn()).toBe(false);
    second.setClassesAvailable(true);
    expect(second.isOn()).toBe(true);
    expect(onChange).toHaveBeenLastCalledWith(true);
  });

  it("stops coloring when the last class is removed, and brings the blue key back", () => {
    const onChange = vi.fn();
    const walkColors = setUpWalkColors({ storage, onChange });
    walkColors.setClassesAvailable(true);
    turnOn();
    walkColors.setClassesAvailable(false);
    expect(walkColors.isOn()).toBe(false);
    expect(onChange).toHaveBeenLastCalledWith(false);
    expect(keyRow("building").hidden).toBe(false);
    expect(keyRow("walk-green").hidden).toBe(true);
  });
});

describe("the 'My classes' link in the hint", () => {
  beforeEach(() => {
    document.documentElement.innerHTML = readFileSync("index.html", "utf8");
  });

  it("scrolls so My classes sits a fifth of the way down the screen, not at the very top", () => {
    setUpWalkColors({ storage: new MemoryStorage(), onChange: () => {} });
    const section = document.querySelector<HTMLElement>("#classes-section")!;
    section.getBoundingClientRect = () => ({ top: 1500 }) as DOMRect;
    Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
    Object.defineProperty(window, "scrollY", { value: 200, configurable: true });
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});

    const link = document.querySelector<HTMLAnchorElement>("#walk-colors-hint a")!;
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    link.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    expect(scrollTo).toHaveBeenCalledWith({ top: 1500 + 200 - 160, behavior: "smooth" });
  });

  it("puts the cursor where you'd act next: the sign-in button when signed out", () => {
    setUpWalkColors({ storage: new MemoryStorage(), onChange: () => {} });
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    document.querySelector<HTMLButtonElement>("#classes-sign-in")!.hidden = false;
    document.querySelector<HTMLAnchorElement>("#walk-colors-hint a")!.click();
    expect(document.activeElement).toBe(document.querySelector("#classes-sign-in"));
  });

  it("…or the class name box when signed in", () => {
    setUpWalkColors({ storage: new MemoryStorage(), onChange: () => {} });
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    document.querySelector<HTMLFormElement>("#add-class-form")!.hidden = false;
    document.querySelector<HTMLAnchorElement>("#walk-colors-hint a")!.click();
    expect(document.activeElement).toBe(document.querySelector('#add-class-form input[name="name"]'));
  });
});

describe("apartment pins stay blue unless the person asks for walk colors", () => {
  beforeEach(() => {
    document.documentElement.innerHTML = readFileSync("index.html", "utf8");
  });

  it("keeps the switch off when classes are added, so pins stay blue", () => {
    const onChange = vi.fn();
    const walkColors = setUpWalkColors({ storage: new MemoryStorage(), onChange });
    walkColors.setClassesAvailable(true);
    expect(walkColors.isOn()).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
    expect(document.querySelector<HTMLInputElement>("#walk-colors-toggle")!.checked).toBe(false);
  });

  it("only colors pins for someone who turned the switch on", () => {
    const storage = new MemoryStorage();
    storage.setItem("colorPinsByWalk", "on");
    const walkColors = setUpWalkColors({ storage, onChange: () => {} });
    walkColors.setClassesAvailable(true);
    expect(walkColors.isOn()).toBe(true);
  });
});
