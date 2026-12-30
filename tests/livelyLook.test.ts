// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => {
  document.documentElement.innerHTML = readFileSync("index.html", "utf8");
});

const css = readFileSync("src/livelyLook.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

it("keeps the app's own colors: Illini navy and orange, with no new color names", () => {
  const redefined = [...css.matchAll(/(--(?:navy|orange|color|illini|industrial)[\w-]*):/g)].map(([, name]) => name);
  expect(redefined).toEqual([]);
  const declarations = [...css.matchAll(/\{([^{}]*)\}/g)].map(([, body]) => body).join("");
  const typedIn = [...declarations.matchAll(/#[0-9a-f]{3,8}\b/gi)].map(([hex]) => hex.toLowerCase()).filter((hex) => hex !== "#ffffff");
  expect(typedIn).toEqual([]);
});

it("never puts white text on orange, which is too faint to read", () => {
  const orange = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, , body]) => /background(-color)?:[^;]*50%, var\(--orange-500\) 50%/.test(body));
  expect(orange.length).toBeGreaterThan(0);
  expect(orange.filter(([, , body]) => !body.includes("color: var(--color-on-orange)"))).toEqual([]);
});

it("applies to every screen, not just one", () => {
  const selectors = [...css.matchAll(/([^{}]+)\{/g)].map(([, selector]) => selector.trim()).filter((selector) => !selector.startsWith("@") && !/^(from|to|\d+%)/.test(selector));
  expect(selectors.filter((selector) => !selector.startsWith("body[data-screen"))).toEqual([]);
});

it("ties motion to scrolling only for people who haven't asked for less motion", () => {
  const withoutMotionBlock = css.split("@media (prefers-reduced-motion: no-preference)")[0];
  expect(css).toContain("animation-timeline");
  expect(withoutMotionBlock).not.toContain("animation-timeline");
});

describe("the welcome picture on an empty Search tab", () => {
  it("is in the Search tab, says what to do, and hides its drawing from screen readers", () => {
    const welcome = document.querySelector("#sidebar-search .welcome")!;
    expect(welcome.querySelector(".welcome__hint")?.textContent).toMatch(/rent|beds/i);
    expect(welcome.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("gives way to the matches as soon as there are some", () => {
    expect(css).toMatch(/#sidebar-search:has\(#needs-results:not\(\[hidden\]\)\) \.welcome\s*\{\s*display: none;/);
  });
});

it("brings an apartment's panel in from below on phones, since sliding in sideways would push the page over", () => {
  expect(css).toMatch(/@media \(max-width: 800px\)\s*\{\s*body\[data-screen\] \.details-panel:not\(\[hidden\]\)\s*\{\s*animation-name: fade-up;/);
});

it.each(["classes", "roommates", "chat"])("%s has its own scene for when nobody's signed in, hidden from screen readers and until then", (screen) => {
  const scene = document.querySelector(`#${screen}-section > .scene`);
  expect(scene?.getAttribute("aria-hidden")).toBe("true");
  expect(css).toMatch(/body\[data-screen\] \.scene\s*\{\s*display: none;/);
});
