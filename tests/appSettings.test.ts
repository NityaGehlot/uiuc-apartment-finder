// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSettings } from "../src/appSettings.ts";
import { chooseInitialMap } from "../src/mapSwitcher.ts";
import { prefersLessMotion, scrollBehavior } from "../src/motion.ts";

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.motion;
});

describe("settings", () => {
  it("start by following Champaign's time, the device's motion choice, and the last map used", () => {
    expect(createSettings().all()).toEqual({ sky: "auto", motion: "auto", startMap: "last" });
  });

  it("are still there after a reload", () => {
    const settings = createSettings();
    settings.set("sky", "sunset");
    settings.set("motion", "off");
    settings.set("startMap", "threeD");
    expect(createSettings().all()).toEqual({ sky: "sunset", motion: "off", startMap: "threeD" });
  });

  it.each(["not json", "null", '{"sky":"purple","motion":7}'])("ignore damaged saved settings: %s", (saved) => {
    localStorage.setItem("uiuc-apartment-finder:settings", saved);
    expect(createSettings().all()).toEqual({ sky: "auto", motion: "auto", startMap: "last" });
  });

  it("still work for this visit when the browser won't store them", () => {
    const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    const settings = createSettings(blocked);
    settings.set("sky", "night");
    expect(settings.all().sky).toBe("night");
  });

  it("tell whoever is listening what changed", () => {
    const settings = createSettings();
    const heard = vi.fn();
    settings.onChange(heard);
    settings.set("sky", "day");
    expect(heard).toHaveBeenCalledOnce();
  });
});

describe("animations off", () => {
  it("counts everywhere the app asks about motion, including after a reload", () => {
    expect(prefersLessMotion()).toBe(false);
    expect(scrollBehavior()).toBe("smooth");
    createSettings().set("motion", "off");
    expect(prefersLessMotion()).toBe(true);
    expect(scrollBehavior()).toBe("auto");
    delete document.documentElement.dataset.motion;
    createSettings();
    expect(prefersLessMotion()).toBe(true);
  });

  it("can be turned back on", () => {
    const settings = createSettings();
    settings.set("motion", "off");
    settings.set("motion", "auto");
    expect(prefersLessMotion()).toBe(false);
  });

  it("stops the page's own animations too, including the ones tied to scrolling", () => {
    const css = readFileSync("src/tokens.css", "utf8");
    expect(css).toMatch(/:root\[data-motion="off"\][^{]*\{[^}]*animation-duration: 1ms !important;[^}]*animation-timeline: auto !important;/);
  });

  it("is asked in one place, so no part of the app forgets the setting", async () => {
    const { readdirSync } = await import("node:fs");
    const files = readdirSync("src").filter((name) => name.endsWith(".ts") && name !== "motion.ts");
    expect(files.filter((name) => /prefers-reduced-motion|behavior: "smooth"/.test(readFileSync(`src/${name}`, "utf8")))).toEqual([]);
  });
});

describe("the map the app opens in", () => {
  it("is the last one used, unless Settings picks one", () => {
    expect(chooseInitialMap("threeD", "last")).toBe("threeD");
    expect(chooseInitialMap("threeD", "flat")).toBe("flat");
    expect(chooseInitialMap(null, "threeD")).toBe("threeD");
  });
});
