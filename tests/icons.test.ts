// @vitest-environment happy-dom
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fillIcons, icon, withIcon } from "../src/icons.ts";

describe("icons", () => {
  it("draws a line icon that takes the text's color and size, hidden from screen readers", () => {
    const walk = icon("walk");
    expect(walk.tagName.toLowerCase()).toBe("svg");
    expect(walk.getAttribute("class")).toBe("icon");
    expect(walk.dataset.icon).toBe("walk");
    expect(walk.getAttribute("aria-hidden")).toBe("true");
    expect(walk.getAttribute("focusable")).toBe("false");
    expect(walk.getAttribute("stroke")).toBe("currentColor");
    expect(walk.querySelectorAll("path").length).toBeGreaterThan(1);
    // Tabler's invisible 24×24 box is left out.
    expect(walk.innerHTML).not.toContain("M0 0h24v24H0z");
  });

  it("has a filled version for showing what's chosen", () => {
    const star = icon("star", { filled: true });
    expect(star.getAttribute("fill")).toBe("currentColor");
    expect(star.dataset.filled).toBe("true");
    expect(icon("star").getAttribute("fill")).toBe("none");
  });

  it("puts an icon before a label", () => {
    const button = document.createElement("button");
    withIcon(button, "star", "Save");
    expect(button.querySelector("svg")?.dataset.icon).toBe("star");
    expect(button.textContent).toBe("Save");
  });

  it("fills the icon spots in the page", () => {
    document.body.innerHTML = '<a><span data-icon="users"></span>Roommates</a>';
    fillIcons(document);
    expect(document.querySelector("span[data-icon] svg")?.getAttribute("data-icon")).toBe("users");
  });
});

/** Emoji and the text symbols that stood in for icons (stars, checks, crosses, arrows, page arrows). */
const ICON_STAND_INS = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF\u2B50\u2197\u2039\u203A]/u;

it("uses icons, not emoji or symbols, everywhere in the app", () => {
  const files = ["index.html", ...readdirSync("src").filter((name) => name.endsWith(".ts")).map((name) => `src/${name}`)];
  const found = files.flatMap((file) =>
    readFileSync(file, "utf8")
      .split("\n")
      .map((line, index) => ({ file, line: index + 1, text: line.trim() }))
      // Comments may name the old symbols.
      .filter(({ text }) => !/^(\/\/|\/\*|\*)/.test(text) && ICON_STAND_INS.test(text.replace(/\/\/.*$/, ""))),
  );
  expect(found.map(({ file, line, text }) => `${file}:${line} ${text}`)).toEqual([]);
});
