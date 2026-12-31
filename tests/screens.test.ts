// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { currentScreen, onScreenChange, screenFromHash, setUpScreens, showScreen } from "../src/screens.ts";
import { fillIcons } from "../src/icons.ts";

beforeEach(() => {
  document.documentElement.innerHTML = readFileSync("index.html", "utf8");
  history.replaceState(null, "", "/");
});

const tab = (screen: string) => document.querySelector<HTMLAnchorElement>(`[data-screen-tab="${screen}"]`)!;
/** Shown on the current screen: not switched off for it (and not hidden for some other reason). */
const shown = (selector: string) => !document.querySelector(selector)!.closest(".off-screen");

describe("screenFromHash", () => {
  it("opens Home from a plain address, My classes from #classes, and Apartments from anything else", () => {
    expect(screenFromHash("#classes")).toBe("classes");
    expect(screenFromHash("#apartments")).toBe("apartments");
    expect(screenFromHash("")).toBe("home");
    expect(screenFromHash("#home")).toBe("home");
    expect(screenFromHash("#something-else")).toBe("apartments");
  });

  it("opens Roommates from #roommates and from an invite link", () => {
    expect(screenFromHash("#roommates")).toBe("roommates");
    expect(screenFromHash("#roommates/join/AbCdEfGhIjKlMnOpQrSt")).toBe("roommates");
  });

  it("opens Settings from #settings, and from the address of one of its parts", () => {
    expect(screenFromHash("#settings")).toBe("settings");
    expect(screenFromHash("#settings/sky")).toBe("settings");
  });

  it("opens Chat from #chat", () => {
    expect(screenFromHash("#chat")).toBe("chat");
  });
});

describe("how much the page says", () => {
  it("has no paragraphs of instructions: every heading, label, and note is a few words", () => {
    const visible = [...document.querySelectorAll("h2, h3, label, legend, p, .map-key__name, button, summary")].filter(
      (element) => !element.closest(".visually-hidden, script, dialog, [data-help]") && !element.classList.contains("visually-hidden"),
    );
    /** What's on screen: a label's own words (not its menu's options), without text kept for screen readers. */
    const shown = (element: Element) => {
      const copy = element.cloneNode(true) as Element;
      copy.querySelectorAll(".visually-hidden, select, option").forEach((hidden) => hidden.remove());
      return copy.textContent ?? "";
    };
    const wordy = visible
      .map((element) => shown(element).replace(/\s+/g, " ").trim())
      .filter((text) => text.split(/\s+/).length > 10);
    expect(wordy).toEqual([]);
  });

  it("has no footer line repeating what each price table says", () => {
    expect(document.querySelector(".page-footer")).toBeNull();
  });
});

describe("the navigation bar", () => {
  it("holds every screen, in order, with a name and an icon, and your account", () => {
    fillIcons(document);
    const nav = document.querySelector<HTMLElement>("nav.app-nav")!;
    const tabs = [...nav.querySelectorAll<HTMLAnchorElement>("[data-screen-tab]")];
    expect(tabs.map((each) => each.dataset.screenTab)).toEqual(["home", "apartments", "classes", "roommates", "chat"]);
    expect(tabs.map((each) => each.querySelector(".app-nav__label")?.textContent)).toEqual(["Home", "Apartments", "My Classes", "Roommates", "Chat"]);
    for (const each of tabs) {
      expect(each.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    }
    expect(nav.querySelector("#account-button")).not.toBeNull();
    expect(document.querySelectorAll("nav.app-nav [data-screen-tab]")).toHaveLength(5);
  });

  it("names the app at the top of the bar", () => {
    expect(document.querySelector("nav.app-nav h1")!.textContent!.replace(/\s+/g, " ").trim()).toBe("UIUC Apartment Finder");
  });
});

describe("the two screens", () => {
  it("opens on Home, which has the window to itself", () => {
    setUpScreens();
    expect(currentScreen()).toBe("home");
    expect(tab("home").getAttribute("aria-current")).toBe("page");
    expect(shown("#home-section")).toBe(true);
    for (const selector of ["main", "#chat-section", "#week-section"]) {
      expect(shown(selector), selector).toBe(false);
    }
  });

  it("goes from Home to a screen from any of its links, and leaves Home behind", () => {
    setUpScreens();
    document.querySelector<HTMLElement>('#home-section [data-screen-tab="apartments"]')!.click();
    expect(currentScreen()).toBe("apartments");
    expect(shown("#home-section")).toBe(false);
  });

  it("opens on Apartments from #apartments, with that tab marked as the current page", () => {
    history.replaceState(null, "", "/#apartments");
    setUpScreens();
    expect(currentScreen()).toBe("apartments");
    expect(document.body.dataset.screen).toBe("apartments");
    expect(tab("apartments").getAttribute("aria-current")).toBe("page");
    expect(tab("classes").hasAttribute("aria-current")).toBe(false);
  });

  it("opens straight to My classes from a #classes link", () => {
    history.replaceState(null, "", "/#classes");
    setUpScreens();
    expect(currentScreen()).toBe("classes");
    expect(tab("classes").getAttribute("aria-current")).toBe("page");
  });

  it("shows the apartment parts on Apartments, with the map and its class tags, but not My classes", () => {
    history.replaceState(null, "", "/#apartments");
    setUpScreens();
    for (const selector of ["#apartment-search", "#map-section", "#needs-form", ".walk-colors", "#saved-section", "#compare-section", "#add-section"]) {
      expect(shown(selector), selector).toBe(true);
    }
    expect(shown("#classes-section")).toBe(false);
    expect(shown('#map-key [data-kind="class"]')).toBe(true);
    expect(shown('#map-key [data-kind="saved"]')).toBe(false);
  });

  it("shows My classes beside the map (with its search box) on My classes, without the needs box, saved list, Compare, or Add", () => {
    setUpScreens();
    tab("classes").click();
    expect(currentScreen()).toBe("classes");
    expect(location.hash).toBe("#classes");
    for (const selector of ["#classes-section", "#map-section", "#apartment-search"]) {
      expect(shown(selector), selector).toBe(true);
    }
    for (const selector of ["#needs-form", ".walk-colors", "#rent-overlay-control", "#buildings-status", "#saved-section", "#compare-section", "#add-section"]) {
      expect(shown(selector), selector).toBe(false);
    }
  });

  it("puts adding classes in its own section after the map and your class list", () => {
    setUpScreens();
    showScreen("classes");
    const addSection = document.querySelector<HTMLElement>("#add-classes-section")!;
    expect(shown("#add-classes-section")).toBe(true);
    expect(addSection.querySelector("#class-finder")).not.toBeNull();
    expect(addSection.querySelector("#add-class-form")).not.toBeNull();
    expect(document.querySelector("#classes-section #class-finder, #classes-section #add-class-form")).toBeNull();
    const order = [...document.querySelectorAll("main > section")].map((section) => section.id).filter((id) => ["map-section", "classes-section", "add-classes-section"].includes(id));
    expect(order).toEqual(["map-section", "classes-section", "add-classes-section"]);
    showScreen("apartments");
    expect(shown("#add-classes-section")).toBe(false);
  });

  it("keeps Add classes short: the course search is always there, and adding by building opens when you need it", () => {
    const addSection = document.querySelector<HTMLElement>("#add-classes-section")!;
    const byBuilding = addSection.querySelector<HTMLDetailsElement>("details.add-by-building")!;
    expect(byBuilding.open).toBe(false);
    expect(byBuilding.querySelector("summary")!.textContent).toBe("Not listed? Add a class by building");
    expect(byBuilding.querySelector("#add-class-form")).not.toBeNull();
    expect(addSection.firstElementChild!.id).toBe("add-classes-heading");
    expect(addSection.children[1].id).toBe("class-finder");
  });

  it("keeps only the class and saved-apartment rows in the map key on My classes", () => {
    setUpScreens();
    showScreen("classes");
    const keyRows = [...document.querySelectorAll<HTMLElement>("#map-key > li")].filter((row) => !row.classList.contains("off-screen"));
    expect(keyRows.map((row) => row.querySelector<HTMLElement>("[data-kind]")!.dataset.kind)).toEqual(["class", "saved"]);
  });

  it("shows the roommate group beside the map on Roommates, and nothing about classes or the needs box", () => {
    setUpScreens();
    tab("roommates").click();
    expect(currentScreen()).toBe("roommates");
    expect(location.hash).toBe("#roommates");
    for (const selector of ["#roommates-section", "#map-section", "#apartment-search"]) {
      expect(shown(selector), selector).toBe(true);
    }
    for (const selector of ["#classes-section", "#add-classes-section", "#needs-form", "#saved-section", "#compare-section", "#add-section", "#map-key"]) {
      expect(shown(selector), selector).toBe(false);
    }
    showScreen("apartments");
    expect(shown("#roommates-section")).toBe(false);
  });

  it("goes back to Apartments with the browser's Back button", () => {
    setUpScreens();
    showScreen("classes");
    history.replaceState(null, "", "/#apartments");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    expect(currentScreen()).toBe("apartments");
    expect(shown("#classes-section")).toBe(false);
  });

  it("tells the map when the screen changes, so it can resize and show the right pins", () => {
    setUpScreens();
    const listener = vi.fn();
    onScreenChange(listener);
    showScreen("classes");
    showScreen("classes");
    showScreen("apartments");
    expect(listener.mock.calls).toEqual([["classes"], ["apartments"]]);
  });
});
