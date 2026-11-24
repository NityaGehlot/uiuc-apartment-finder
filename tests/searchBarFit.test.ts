import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync("src/style.css", "utf8");

it("shrinks the map's search bar while an apartment's panel covers the side of a wide map, so it never runs under the panel", () => {
  // The panel only sits on the map above 800px wide; on narrower screens it moves below the map.
  const wide = [...css.matchAll(/@media \(min-width: 801px\) \{([\s\S]*?)\n\}/g)].map(([, block]) => block).join("\n");
  const rule = wide.match(/\.map-layout:has\(> \.details-panel:not\(\[hidden\]\)\) \.apartment-search \{([^}]*)\}/)?.[1] ?? "";
  // 12px of map on the left, the bar, 12px of map, then the panel (340px, or 45% of a small map).
  expect(rule.replace(/\s+/g, " ")).toContain("width: min(380px, calc(100% - 24px - min(340px, 45%)));");
});
