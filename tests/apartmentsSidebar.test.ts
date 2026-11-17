// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { setUpApartmentsSidebar } from "../src/apartmentsSidebar.ts";

beforeEach(() => {
  document.documentElement.innerHTML = readFileSync("index.html", "utf8");
  history.replaceState(null, "", "/");
});

const tabs = () => [...document.querySelectorAll<HTMLButtonElement>('#apartments-sidebar [role="tab"]')];
const tab = (name: string) => tabs().find((each) => each.textContent?.trim() === name)!;
/** The panel a tab shows, and whether it's showing. */
const panelOf = (name: string) => document.getElementById(tab(name).getAttribute("aria-controls")!)!;
const showing = () => tabs().filter((each) => !panelOf(each.textContent!.trim()).hidden).map((each) => each.textContent!.trim());

describe("the Apartments side panel", () => {
  it("has Search, Saved, Compare, and Add, each holding its own part of the page", () => {
    setUpApartmentsSidebar();
    expect(tabs().map((each) => each.textContent?.trim())).toEqual(["Search", "Saved", "Compare", "Add"]);
    expect(panelOf("Search").querySelector("#needs-form")).not.toBeNull();
    expect(panelOf("Search").querySelector(".walk-colors")).not.toBeNull();
    expect(panelOf("Saved").querySelector("#saved-section")).not.toBeNull();
    expect(panelOf("Compare").querySelector("#compare-section")).not.toBeNull();
    expect(panelOf("Add").querySelector("#add-section")).not.toBeNull();
  });

  it("starts on Search, showing only its panel", () => {
    setUpApartmentsSidebar();
    expect(showing()).toEqual(["Search"]);
    expect(tab("Search").getAttribute("aria-selected")).toBe("true");
    expect(tab("Saved").getAttribute("aria-selected")).toBe("false");
    // Only the chosen tab is in the Tab key order; arrow keys reach the others.
    expect(tab("Search").tabIndex).toBe(0);
    expect(tab("Saved").tabIndex).toBe(-1);
  });

  it("switches panels when a tab is clicked, and says which one for the layout", () => {
    setUpApartmentsSidebar();
    tab("Compare").click();
    expect(showing()).toEqual(["Compare"]);
    expect(tab("Compare").getAttribute("aria-selected")).toBe("true");
    expect(tab("Search").getAttribute("aria-selected")).toBe("false");
    expect(document.body.dataset.apartmentsPanel).toBe("compare");
  });

  it("moves between tabs with the arrow keys, Home, and End", () => {
    setUpApartmentsSidebar();
    const press = (key: string) => document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    tab("Search").focus();
    press("ArrowRight");
    expect(showing()).toEqual(["Saved"]);
    expect(document.activeElement).toBe(tab("Saved"));
    press("End");
    expect(showing()).toEqual(["Add"]);
    press("ArrowRight");
    expect(showing()).toEqual(["Search"]);
    press("ArrowLeft");
    expect(showing()).toEqual(["Add"]);
    press("Home");
    expect(showing()).toEqual(["Search"]);
  });

  it("opens the panel holding whatever a link points to, like “add it yourself”", () => {
    const sidebar = setUpApartmentsSidebar();
    location.hash = "#add-heading";
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    expect(showing()).toEqual(["Add"]);
    sidebar.reveal(document.querySelector("#needs-form")!);
    expect(showing()).toEqual(["Search"]);
  });
});
