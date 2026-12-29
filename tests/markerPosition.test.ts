import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync("src/style.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const main = readFileSync("src/main.ts", "utf8");

/** The bodies of every rule that styles the marker itself, not something inside it. */
function rulesFor(marker: string): string[] {
  const itself = new RegExp(`\\.${marker}(--[\\w-]+)?(:(hover|focus-visible))?$`);
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, selectors]) => selectors.split(",").some((selector) => itself.test(selector.trim())))
    .map(([, , body]) => body);
}

// MapLibre places every marker with `position: absolute` and moves it with `transform`. On the built
// site our styles win over MapLibre's, so a position of our own stretches the marker across the map
// in the wrong place, and a transition on transform makes it trail behind the map.
it.each(["class-marker", "quad-marker", "apartment-pin", "route-label", "searched-place"])("leaves placing .%s on the map to MapLibre", (marker) => {
  for (const body of rulesFor(marker)) {
    expect(body).not.toMatch(/(^|[\s;])(position|transform|transition):/);
  }
});

it("loads MapLibre's styles before ours, as the built site does, so both look the same", () => {
  const mapLibre = main.indexOf('import "maplibre-gl/dist/maplibre-gl.css"');
  expect(mapLibre).toBeGreaterThanOrEqual(0);
  expect(mapLibre).toBeLessThan(main.indexOf('import "./style.css"'));
});
