// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { createSettings } from "../src/appSettings.ts";
import { followSky, skyAt } from "../src/champaignSky.ts";

describe("the sky over Champaign", () => {
  it.each([
    ["a winter noon", "2026-12-31T12:00:00-06:00", "day"],
    ["a winter sunset, about 4:36 PM", "2026-12-31T16:36:00-06:00", "sunset"],
    ["a winter dinner time", "2026-12-31T18:00:00-06:00", "night"],
    ["just before midnight", "2026-12-31T23:59:00-06:00", "night"],
    ["a winter sunrise, about 7:16 AM", "2026-12-31T07:16:00-06:00", "sunrise"],
    ["a summer evening at 6 PM, still light", "2026-06-21T18:00:00-05:00", "day"],
    ["a summer sunset, about 8:26 PM", "2026-06-21T20:26:00-05:00", "sunset"],
    ["a summer sunrise, about 5:24 AM", "2026-06-21T05:24:00-05:00", "sunrise"],
    ["a summer night at 11 PM", "2026-06-21T23:00:00-05:00", "night"],
  ])("knows %s", (_, time, sky) => {
    expect(skyAt(new Date(time))).toBe(sky);
  });
});

describe("the sky on the page", () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.body.dataset.sky;
  });

  it("follows Champaign's time, and changes as time passes", () => {
    let now = new Date("2026-12-31T12:00:00-06:00");
    const sky = followSky(createSettings(), () => now);
    expect(document.body.dataset.sky).toBe("day");
    now = new Date("2026-12-31T21:00:00-06:00");
    sky.update();
    expect(document.body.dataset.sky).toBe("night");
  });

  it("stays at the sky picked in Settings, right away, until it's set to follow the time again", () => {
    const settings = createSettings();
    followSky(settings, () => new Date("2026-12-31T12:00:00-06:00"));
    settings.set("sky", "night");
    expect(document.body.dataset.sky).toBe("night");
    settings.set("sky", "auto");
    expect(document.body.dataset.sky).toBe("day");
  });
});
