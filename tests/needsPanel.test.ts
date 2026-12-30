// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BuildingWithDetails } from "../src/apartmentBuilding.ts";
import { type ApartmentNeeds, type NeedsResult, NO_NEEDS, priceRangeLabel } from "../src/apartmentNeeds.ts";
import { type NeedsStore, setUpNeedsPanel } from "../src/needsPanel.ts";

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

const form = () => document.querySelector<HTMLFormElement>("#needs-form")!;
const field = <T extends HTMLElement>(name: string) => form().elements.namedItem(name) as unknown as T;
const noPriceKeyRow = () => document.querySelector<HTMLElement>('#map-key .map-key__dot[data-kind="no-price"]')!.closest("li")!;

function choose(name: string, value: string): void {
  const input = field<HTMLInputElement | HTMLSelectElement>(name);
  input.value = value;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function building(name: string): BuildingWithDetails {
  return { id: name.toLowerCase(), name, addressOnly: false, address: "", latitude: 40.11, longitude: -88.23, website: null, landlord: null, floors: null, details: {} };
}

function result(names: string[], noPriceCount = 0): NeedsResult {
  return {
    fits: new Map(),
    matches: names.map((name, index) => ({ building: building(name), walkMinutes: 3 + index, rentPerBed: { min: 900 + index * 10, max: null } })),
    noPriceCount,
  };
}

describe("the needs box", () => {
  it("tells the app what was chosen as soon as an answer changes", () => {
    const onChange = vi.fn<(needs: ApartmentNeeds) => void>();
    setUpNeedsPanel({ storage, onChange, onPick: () => {} });
    choose("rentRange", "800-900");
    choose("bedrooms", "2");
    expect(onChange).toHaveBeenLastCalledWith({ minRentPerBed: 800, maxRentPerBed: 900, bedrooms: 2, maxWalkMinutes: null, walkTo: "quad", hideFullyLeased: true });
    choose("rentRange", "1600-");
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ minRentPerBed: 1600, maxRentPerBed: null }));
  });

  it("offers $100 price ranges to choose from instead of a number to type", () => {
    setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {} });
    const labels = [...field<HTMLSelectElement>("rentRange").options].map((option) => option.textContent);
    expect(labels).toEqual([
      "Any",
      "Under $500",
      "$500 – $600",
      "$600 – $700",
      "$700 – $800",
      "$800 – $900",
      "$900 – $1,000",
      "$1,000 – $1,100",
      "$1,100 – $1,200",
      "$1,200 – $1,300",
      "$1,300 – $1,400",
      "$1,400 – $1,500",
      "$1,500 – $1,600",
      "$1,600 and up",
    ]);
  });

  it("labels each range the same way the app describes it elsewhere", () => {
    setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {} });
    for (const option of [...field<HTMLSelectElement>("rentRange").options].slice(1)) {
      const [low, high] = option.value.split("-").map((part) => (part === "" ? null : Number(part)));
      expect(priceRangeLabel({ ...NO_NEEDS, minRentPerBed: low, maxRentPerBed: high })).toBe(option.textContent);
    }
  });

  it("remembers the answers after a reload, and Clear empties them", () => {
    setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {} });
    choose("maxWalkMinutes", "15");
    choose("rentRange", "600-700");

    document.documentElement.innerHTML = readFileSync("index.html", "utf8");
    const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {} });
    expect(field<HTMLSelectElement>("maxWalkMinutes").value).toBe("15");
    expect(panel.needs().maxWalkMinutes).toBe(15);
    expect(field<HTMLSelectElement>("rentRange").value).toBe("600-700");

    document.querySelector<HTMLButtonElement>("#needs-clear")!.click();
    expect(panel.needs().maxWalkMinutes).toBeNull();
    expect(field<HTMLSelectElement>("maxWalkMinutes").value).toBe("");
  });

  it("drops a saved price that isn't one of the ranges, instead of filtering by a price the box doesn't show", () => {
    storage.setItem("apartmentNeeds", JSON.stringify({ maxRentPerBed: 1000, bedrooms: 2 }));
    const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {} });
    expect(field<HTMLSelectElement>("rentRange").value).toBe("");
    expect(panel.needs()).toEqual(expect.objectContaining({ minRentPerBed: null, maxRentPerBed: null, bedrooms: 2 }));
  });

  it("only offers walking to your classes once you've added some", () => {
    const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {} });
    const classesOption = () => field<HTMLSelectElement>("walkTo").querySelector<HTMLOptionElement>('option[value="classes"]')!;
    expect(classesOption().disabled).toBe(true);
    panel.setClassesAvailable(true);
    expect(classesOption().disabled).toBe(false);
  });
});

describe("the needs results", () => {
  it("shows the count and the best matches, and opens one when it's clicked", () => {
    const onPick = vi.fn();
    const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick });
    panel.showResults(result(["Close", "Far"], 3));
    expect(document.querySelector("#needs-count")!.textContent).toBe("2 apartments match · 3 without prices hidden");
    const items = [...document.querySelectorAll<HTMLButtonElement>("#needs-matches button")];
    expect(items.map((item) => item.querySelector(".needs-match__name")!.textContent)).toEqual(["Close", "Far"]);
    expect(items[0].textContent).toMatch(/\$900\/bed/);
    expect(items[0].textContent).toMatch(/3 min/);
    panel.showResults({ fits: new Map(), matches: [{ building: building("Spread"), walkMinutes: 9, rentPerBed: { min: 725, max: 800 } }], noPriceCount: 0 });
    expect(document.querySelector("#needs-matches button")!.textContent).toMatch(/\$725–\$800\/bed/);
    items[1].click();
    expect(onPick).toHaveBeenCalledWith("far");
  });

  describe("match cards", () => {
    const photo = { imageId: "123", year: 2024, creator: "illini_photos" };
    const withPhoto = (name: string) => ({ ...building(name), photo });
    const card = (index = 0) => document.querySelectorAll<HTMLElement>("#needs-matches .needs-match")[index];

    it("leads with the apartment's photo, its price in big type, and the minutes as a badge on the photo", async () => {
      const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {}, photoAddress: async () => "https://images.example/123.jpg" });
      panel.showResults({ fits: new Map(), matches: [{ building: withPhoto("Hub"), walkMinutes: 7, rentPerBed: { min: 1150, max: null } }], noPriceCount: 0 });
      const image = card().querySelector<HTMLImageElement>(".needs-match__media img")!;
      expect(image.alt).toBe("Street-level photo of Hub");
      await vi.waitFor(() => expect(image.src).toBe("https://images.example/123.jpg"));
      expect(card().querySelector(".needs-match__badge")!.textContent).toBe("7 min to the Quad");
      expect(card().querySelector(".needs-match__price")!.textContent).toBe("$1,150/bed");
      expect(card().querySelector(".needs-match__name")!.textContent).toBe("Hub");
      // The photo's license asks for its credit.
      expect(card().querySelector(".needs-match__credit")!.textContent).toBe("Mapillary");
    });

    it("credits Wikimedia Commons for a photo that came from there", () => {
      const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {} });
      const chosen = { file: "tower.jpg", source: "Wikimedia Commons" as const, page: "https://commons.wikimedia.org/", creator: "someone", year: 2020, changes: "cropped", license: "CC BY-SA 3.0" };
      panel.showResults({ fits: new Map(), matches: [{ building: { ...building("Tower"), photo: chosen }, walkMinutes: 7, rentPerBed: null }], noPriceCount: 0 });
      expect(card().querySelector(".needs-match__credit")!.textContent).toBe("Wikimedia Commons");
    });

    it("shows a building tile instead when there's no photo, or it won't load", async () => {
      const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {}, photoAddress: async () => null });
      panel.showResults({
        fits: new Map(),
        matches: [
          { building: building("No Photo"), walkMinutes: 4, rentPerBed: null },
          { building: withPhoto("Broken"), walkMinutes: 5, rentPerBed: null },
        ],
        noPriceCount: 0,
      });
      expect(card(0).querySelector(".needs-match__media")!.getAttribute("data-empty")).toBe("true");
      expect(card(0).querySelector('.needs-match__media svg[data-icon="building"]')).not.toBeNull();
      await vi.waitFor(() => expect(card(1).querySelector(".needs-match__media")!.getAttribute("data-empty")).toBe("true"));
      expect(card(1).querySelector(".needs-match__media img")).toBeNull();
      // No price: no price line, rather than a blank one.
      expect(card(0).querySelector(".needs-match__price")).toBeNull();
    });

    it("says the minutes are to class when walks are measured to the person's classes", () => {
      const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {}, photoAddress: async () => null });
      panel.setClassesAvailable(true);
      choose("walkTo", "classes");
      panel.showResults(result(["Close"]));
      expect(card().querySelector(".needs-match__badge")!.textContent).toBe("3 min to class");
    });
  });

  describe("pages of matches", () => {
    const names = () => [...document.querySelectorAll("#needs-matches .needs-match__name")].map((name) => name.textContent);
    const pages = () => document.querySelector<HTMLElement>("#needs-pages")!;
    const previous = () => document.querySelector<HTMLButtonElement>("#needs-previous")!;
    const next = () => document.querySelector<HTMLButtonElement>("#needs-next")!;
    const pageLabel = () => document.querySelector("#needs-page")!.textContent;
    const fourteen = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N"];

    it("shows six at a time (three rows of two), and the arrows swap in the next or previous six", () => {
      const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {} });
      panel.showResults(result(fourteen));
      expect(names()).toEqual(["A", "B", "C", "D", "E", "F"]);
      expect(pageLabel()).toBe("Page 1 of 3");
      expect(previous().disabled).toBe(true);
      next().click();
      expect(names()).toEqual(["G", "H", "I", "J", "K", "L"]);
      expect(pageLabel()).toBe("Page 2 of 3");
      expect(previous().disabled).toBe(false);
      next().click();
      expect(names()).toEqual(["M", "N"]);
      expect(next().disabled).toBe(true);
      previous().click();
      expect(names()).toEqual(["G", "H", "I", "J", "K", "L"]);
    });

    it("has no arrows when every match fits on one page", () => {
      const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {} });
      panel.showResults(result(fourteen));
      expect(pages().hidden).toBe(false);
      panel.showResults(result(["A", "B", "C", "D", "E", "F"]));
      expect(pages().hidden).toBe(true);
      expect(document.querySelector("#needs-more")).toBeNull();
    });

    it("goes back to page 1 when a filter changes", () => {
      const panel = setUpNeedsPanel({ storage, onChange: () => panel.showResults(result(fourteen)), onPick: () => {} });
      panel.showResults(result(fourteen));
      next().click();
      choose("bedrooms", "2");
      expect(pageLabel()).toBe("Page 1 of 3");
      expect(names()[0]).toBe("A");
    });

    it("stays on its page when the same results show again, unless there are now fewer pages", () => {
      const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {} });
      panel.showResults(result(fourteen));
      next().click();
      next().click();
      panel.showResults(result(fourteen));
      expect(pageLabel()).toBe("Page 3 of 3");
      panel.showResults(result(fourteen.slice(0, 8)));
      expect(pageLabel()).toBe("Page 2 of 2");
    });
  });

  it("explains the no-price pin color in the key only while needs are chosen", () => {
    const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {} });
    expect(noPriceKeyRow().hidden).toBe(true);
    panel.showResults(result(["Close"], 3));
    expect(noPriceKeyRow().hidden).toBe(false);
    expect(noPriceKeyRow().querySelector(".map-key__name")!.textContent).toBe("No price or bedroom info (3)");
    panel.showResults(null);
    expect(noPriceKeyRow().hidden).toBe(true);
    expect(document.querySelector<HTMLElement>("#needs-results")!.hidden).toBe(true);
  });
});

/** A stand-in for the needs saved in someone's account. */
class AccountStore implements NeedsStore {
  constructor(public saved: ApartmentNeeds | null = null) {}
  async load() {
    return this.saved;
  }
  async save(needs: ApartmentNeeds) {
    this.saved = needs;
  }
}

const savedNote = () => document.querySelector<HTMLElement>("#needs-saved")!;
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("saved choices the box doesn't offer", () => {
  it("are dropped, so the box never filters by something it shows as Any", () => {
    storage.setItem("apartmentNeeds", JSON.stringify({ ...NO_NEEDS, bedrooms: 2.5, maxWalkMinutes: 7 }));
    const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {} });
    expect(field<HTMLSelectElement>("bedrooms").value).toBe("");
    expect(field<HTMLSelectElement>("maxWalkMinutes").value).toBe("");
    expect(panel.needs()).toEqual(NO_NEEDS);
  });

  it("are dropped when they come from your account too", async () => {
    const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {} });
    await panel.useAccount(new AccountStore({ ...NO_NEEDS, bedrooms: 2.5, maxWalkMinutes: 10 }));
    expect(panel.needs()).toEqual({ ...NO_NEEDS, maxWalkMinutes: 10 });
    expect(field<HTMLSelectElement>("maxWalkMinutes").value).toBe("10");
  });
});

describe("needs saved in your account", () => {
  it("brings back the needs saved in your account when you sign in", async () => {
    const onChange = vi.fn<(needs: ApartmentNeeds) => void>();
    const panel = setUpNeedsPanel({ storage, onChange, onPick: () => {} });
    await panel.useAccount(new AccountStore({ ...NO_NEEDS, bedrooms: 2, maxWalkMinutes: 10 }));
    expect(field<HTMLSelectElement>("bedrooms").value).toBe("2");
    expect(field<HTMLSelectElement>("maxWalkMinutes").value).toBe("10");
    expect(panel.needs()).toEqual({ ...NO_NEEDS, bedrooms: 2, maxWalkMinutes: 10 });
    expect(onChange).toHaveBeenLastCalledWith({ ...NO_NEEDS, bedrooms: 2, maxWalkMinutes: 10 });
  });

  it("saves each change to your account while you're signed in", async () => {
    const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {} });
    const account = new AccountStore();
    await panel.useAccount(account);
    choose("bedrooms", "3");
    await settle();
    expect(account.saved).toEqual({ ...NO_NEEDS, bedrooms: 3 });
  });

  it("keeps what you picked before signing in when your account has nothing saved yet", async () => {
    const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {} });
    choose("bedrooms", "2");
    const account = new AccountStore();
    await panel.useAccount(account);
    expect(account.saved).toEqual({ ...NO_NEEDS, bedrooms: 2 });
    expect(field<HTMLSelectElement>("bedrooms").value).toBe("2");
  });

  it("says when your needs were last saved to your account", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 10, 15, 42));
    const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {} });
    await panel.useAccount(new AccountStore());
    choose("bedrooms", "3");
    await settle();
    expect(savedNote().textContent).toBe("Saved to your account at 3:42 PM");
    vi.useRealTimers();
  });

  it("says plainly when saving to your account fails, and that this browser still has them", async () => {
    const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {} });
    const account = new AccountStore();
    account.save = () => Promise.reject(new Error("offline"));
    await panel.useAccount(account);
    choose("bedrooms", "3");
    await settle();
    expect(savedNote().textContent).toBe("Couldn't save to your account. Your choices are kept in this browser for now.");
  });

  it("says nothing about an account while you're signed out", async () => {
    const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {} });
    await panel.useAccount(new AccountStore());
    await panel.useAccount(null);
    choose("bedrooms", "3");
    await settle();
    expect(savedNote().textContent).toBe("");
  });

  it("stops saving to the account after you sign out", async () => {
    const panel = setUpNeedsPanel({ storage, onChange: () => {}, onPick: () => {} });
    const account = new AccountStore({ ...NO_NEEDS, bedrooms: 2 });
    await panel.useAccount(account);
    await panel.useAccount(null);
    choose("bedrooms", "4");
    await settle();
    expect(account.saved).toEqual({ ...NO_NEEDS, bedrooms: 2 });
  });
});
