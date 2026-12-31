// @vitest-environment happy-dom
import { existsSync, readFileSync, statSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { featuredBuildings, cardLift, setUpHome } from "../src/home.ts";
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

describe("how high a featured card rides", () => {
  const lifts = (scrolled: number) => [0, 1, 2, 3, 4, 5].map((index) => cardLift(index, scrolled, 1000, 6));
  const highest = (scrolled: number) => lifts(scrolled).indexOf(Math.max(...lifts(scrolled)));

  it("peaks at the first card at the start of the row, the last at the end, and each in turn between", () => {
    expect([0, 200, 400, 600, 800, 1000].map(highest)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(cardLift(2, 400, 1000, 6)).toBe(1);
  });

  it("falls away on both sides of the highest card", () => {
    const [first, second, third, fourth, fifth] = lifts(400);
    expect(first).toBeLessThan(second);
    expect(second).toBeLessThan(third);
    expect(fourth).toBeCloseTo(second);
    expect(fifth).toBeLessThan(fourth);
  });

  it("changes a little at a time, so cards glide instead of jumping", () => {
    for (let scrolled = 0; scrolled < 1000; scrolled += 10) {
      expect(Math.abs(cardLift(2, scrolled + 10, 1000, 6) - cardLift(2, scrolled, 1000, 6))).toBeLessThan(0.06);
    }
  });

  it("stays in range when the row bounces past its ends, or is too short to scroll", () => {
    expect(cardLift(0, -40, 1000, 6)).toBe(1);
    expect(cardLift(5, 1040, 1000, 6)).toBe(1);
    expect(cardLift(0, 0, 0, 1)).toBe(1);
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

  it("lifts the cards in turn as the row scrolls, and starts over when the order changes", () => {
    start().setBuildings(places);
    const row = document.querySelector<HTMLElement>("#home-featured")!;
    const highest = () => {
      const lifts = [...row.children].map((item) => Number((item as HTMLElement).style.getPropertyValue("--lift")));
      return lifts.indexOf(Math.max(...lifts));
    };
    expect(highest()).toBe(0);
    Object.defineProperty(row, "scrollWidth", { value: 1500 });
    Object.defineProperty(row, "clientWidth", { value: 500 });
    row.scrollLeft = 1000;
    row.dispatchEvent(new Event("scroll"));
    expect(highest()).toBe(2);
    document.querySelector<HTMLButtonElement>('[data-featured="lowest"]')!.click();
    expect(row.scrollLeft).toBe(0);
    expect(highest()).toBe(0);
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

  it("credits every photo on the page and in the video, as their licenses require", () => {
    const links = [...document.querySelectorAll("#home-credits a")].map((link) => link.getAttribute("href")!);
    const photoPages = [...readFileSync("public/media/CREDITS.md", "utf8").matchAll(/\((https:\/\/(?:commons\.wikimedia\.org\/wiki\/File:|www\.flickr\.com\/photos\/)[^)]+)\)/g)].map(([, page]) => page);
    expect(new Set(photoPages).size).toBe(8);
    expect(photoPages.filter((page) => !links.includes(page))).toEqual([]);
    expect(links).toContain("https://creativecommons.org/licenses/by-sa/4.0");
    expect(links).toContain("https://creativecommons.org/licenses/by-sa/3.0");
  });

  it("shows the video's own first picture while the video loads", () => {
    expect(video().getAttribute("poster")).toBe("media/green-street.jpg");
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

it("pauses the video when animations are turned off in Settings, and plays it again when they're back on", () => {
  const video = document.querySelector<HTMLVideoElement>("#home-video")!;
  const play = vi.spyOn(video, "play").mockResolvedValue();
  const pause = vi.spyOn(video, "pause").mockReturnValue();
  const home = setUpHome({ onOpenApartment: () => {}, reducedMotion: false });
  home.setShowing(true);
  play.mockClear();
  home.setReducedMotion(true);
  expect(pause).toHaveBeenCalled();
  expect(play).not.toHaveBeenCalled();
  home.setReducedMotion(false);
  expect(play).toHaveBeenCalledOnce();
});
