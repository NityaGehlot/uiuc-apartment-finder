// @vitest-environment happy-dom
import { existsSync, readFileSync, statSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { featuredBuildings, setUpHome } from "../src/home.ts";
import type { FloorPlan } from "../src/listings.ts";

const plan = (rent: number | null, status: string | null = null) =>
  ({ name: "A", bedrooms: 1, bathrooms: 1, squareFeetMin: null, squareFeetMax: null, rentPerBedMin: rent, rentPerBedMax: rent, status }) as unknown as FloorPlan;

/** A building this far north of the Main Quad, with a photo and a price unless told otherwise. */
function building(name: string, distance: number, rent: number | null, extra: Partial<BuildingWithDetails> = {}): BuildingWithDetails {
  return {
    id: name, name, addressOnly: false, address: "", latitude: 40.1075 + distance, longitude: -88.2272, website: null, landlord: null, floors: null, details: {},
    photo: { imageId: `photo-${name}`, year: 2024, creator: null },
    listing: { floorPlans: rent === null ? [] : [plan(rent)] } as unknown as BuildingWithDetails["listing"],
    ...extra,
  };
}

const names = (buildings: { building: BuildingWithDetails }[]) => buildings.map(({ building: each }) => each.name);
const places = [building("Far and cheap", 0.02, 500), building("Near", 0.002, 900), building("Middle", 0.01, 700)];

beforeEach(() => {
  document.documentElement.innerHTML = readFileSync("index.html", "utf8");
});

describe("featured apartments", () => {
  it("come closest first, or lowest rent first", () => {
    expect(names(featuredBuildings(places, "closest"))).toEqual(["Near", "Middle", "Far and cheap"]);
    expect(names(featuredBuildings(places, "lowest"))).toEqual(["Far and cheap", "Middle", "Near"]);
  });

  it("only feature places with a real photo and a real price", () => {
    const list = [building("No photo", 0.001, 400, { photo: undefined }), building("No price", 0.001, null), ...places];
    expect(names(featuredBuildings(list, "closest"))).toEqual(["Near", "Middle", "Far and cheap"]);
  });

  it("skip next-door places, whose street photos look the same, and stop at the number asked for", () => {
    const nextDoor = building("Next door to Near", 0.0022, 910);
    expect(names(featuredBuildings([...places, nextDoor], "closest", 2))).toEqual(["Near", "Middle"]);
  });
});

describe("the Home screen", () => {
  const start = (options: Partial<Parameters<typeof setUpHome>[0]> = {}) =>
    setUpHome({ onOpenApartment: vi.fn(), photoAddress: async () => null, reducedMotion: false, ...options });
  const cards = () => [...document.querySelectorAll<HTMLButtonElement>("#home-featured .needs-match")];
  const video = () => document.querySelector<HTMLVideoElement>("#home-video")!;

  it("fills in the featured cards and how many places there are, and opens the one picked", () => {
    const onOpenApartment = vi.fn();
    start({ onOpenApartment }).setBuildings(places);
    expect(cards().map((card) => card.querySelector(".needs-match__name")!.textContent)).toEqual(["Near", "Middle", "Far and cheap"]);
    expect(document.querySelector("#home-count-places")!.textContent).toBe("3");
    cards()[0].click();
    expect(onOpenApartment).toHaveBeenCalledWith("Near");
  });

  it("switches between closest and lowest rent, marking the one chosen", () => {
    start().setBuildings(places);
    const lowest = document.querySelector<HTMLButtonElement>('[data-featured="lowest"]')!;
    lowest.click();
    expect(lowest.getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector('[data-featured="closest"]')!.getAttribute("aria-pressed")).toBe("false");
    expect(cards()[0].textContent).toContain("Far and cheap");
  });

  it("hides the featured part when the apartments couldn't load, leaving the rest of the page", () => {
    start().showError();
    expect(document.querySelector<HTMLElement>("#home-featured-section")!.hidden).toBe(true);
    expect(document.querySelector<HTMLElement>("#home-numbers")!.hidden).toBe(true);
  });

  it("has a silent looping video that one button pauses and plays", () => {
    const play = vi.spyOn(video(), "play").mockResolvedValue();
    const pause = vi.spyOn(video(), "pause").mockImplementation(() => {});
    start().setShowing(true);
    expect(video().hasAttribute("muted") && video().hasAttribute("loop") && video().hasAttribute("playsinline")).toBe(true);
    expect(play).toHaveBeenCalledTimes(1);
    const button = document.querySelector<HTMLButtonElement>("#home-video-toggle")!;
    expect(button.getAttribute("aria-label")).toBe("Pause video");
    button.click();
    expect(pause).toHaveBeenCalledTimes(1);
    expect(button.getAttribute("aria-label")).toBe("Play video");
  });

  it("stops the video on other screens, and doesn't restart one the person paused", () => {
    const play = vi.spyOn(video(), "play").mockResolvedValue();
    const pause = vi.spyOn(video(), "pause").mockImplementation(() => {});
    const home = start();
    home.setShowing(true);
    home.setShowing(false);
    expect(pause).toHaveBeenCalledTimes(1);
    home.setShowing(true);
    document.querySelector<HTMLButtonElement>("#home-video-toggle")!.click();
    home.setShowing(false);
    home.setShowing(true);
    expect(play).toHaveBeenCalledTimes(2);
  });

  it("shows a still picture instead of playing for people who turn motion off", () => {
    const play = vi.spyOn(video(), "play").mockResolvedValue();
    start({ reducedMotion: true }).setShowing(true);
    expect(play).not.toHaveBeenCalled();
    expect(video().getAttribute("poster")).toBeTruthy();
  });

  it("credits every campus photo, as its license requires", () => {
    const credits = document.querySelector("#home-credits")!;
    expect(credits.querySelectorAll('a[href^="https://commons.wikimedia.org/wiki/File:"]')).toHaveLength(4);
    expect(credits.textContent).toContain("Daniel Schwen");
    expect(credits.querySelector('a[href="https://creativecommons.org/licenses/by-sa/4.0"]')).not.toBeNull();
  });

  it("keeps its pictures and video in the app, small enough for a phone", () => {
    const files = [...document.querySelectorAll("#home-section [src], #home-section [poster]")].flatMap((element) => [element.getAttribute("src"), element.getAttribute("poster")]).filter((path) => path !== null);
    expect(files.length).toBeGreaterThan(3);
    for (const file of files) {
      expect(existsSync(`public/${file}`), file).toBe(true);
      expect(statSync(`public/${file}`).size, file).toBeLessThan(file.endsWith(".mp4") ? 7_000_000 : 400_000);
    }
  });
});
