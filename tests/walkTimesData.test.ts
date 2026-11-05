import { beforeEach, describe, expect, it, vi } from "vitest";
import { MAIN_QUAD } from "../src/distance.ts";
import { createWalkTimesLoader, walkTimesFileName } from "../src/walkTimesData.ts";
import { forgetWalkTimes, walkInfo } from "../src/walkTimes.ts";

const buildings = [
  { id: "a", latitude: 40.1045, longitude: -88.2205 },
  { id: "b", latitude: 40.106107, longitude: -88.233016 },
];
const siebel = { latitude: 40.1138, longitude: -88.2249 };
const index = {
  apartmentIds: ["b", "a", "gone"],
  files: { "Main Quad": "main-quad.json", "Siebel Center for Computer Science": "siebel-center-for-computer-science.json" },
};

beforeEach(() => forgetWalkTimes());

function fakeFiles(files: Record<string, unknown>) {
  return vi.fn(async (fileName: string) => {
    if (!(fileName in files)) {
      throw new Error(`${fileName}: HTTP 404`);
    }
    return files[fileName];
  });
}

describe("walkTimesFileName", () => {
  it("is a plain, safe file name for each place", () => {
    expect(walkTimesFileName("Siebel Center for Computer Science")).toBe("siebel-center-for-computer-science.json");
    expect(walkTimesFileName("Literatures, Cultures & Linguistics Building")).toBe("literatures-cultures-linguistics-building.json");
  });
});

describe("loading walking times for the places the person needs", () => {
  it("loads a place's file and remembers each apartment's walk along streets", async () => {
    const loadFile = fakeFiles({ "walk-times/index.json": index, "walk-times/main-quad.json": { meters: [800, 560, 999] } });
    const loader = createWalkTimesLoader(loadFile);
    await loader.load("Main Quad", MAIN_QUAD, buildings);
    expect(walkInfo(buildings[0], MAIN_QUAD)).toEqual({ minutes: 7, meters: 560, estimate: false });
    expect(walkInfo(buildings[1], MAIN_QUAD).meters).toBe(800);
  });

  it("asks for each file only once, and the index only once", async () => {
    const loadFile = fakeFiles({
      "walk-times/index.json": index,
      "walk-times/main-quad.json": { meters: [800, 560, 999] },
      "walk-times/siebel-center-for-computer-science.json": { meters: [1635, 1476, 1] },
    });
    const loader = createWalkTimesLoader(loadFile);
    await loader.load("Main Quad", MAIN_QUAD, buildings);
    await loader.load("Main Quad", MAIN_QUAD, buildings);
    await loader.load("Siebel Center for Computer Science", siebel, buildings);
    expect(loadFile.mock.calls.map(([fileName]) => fileName)).toEqual([
      "walk-times/index.json",
      "walk-times/main-quad.json",
      "walk-times/siebel-center-for-computer-science.json",
    ]);
    expect(walkInfo(buildings[0], siebel).meters).toBe(1476);
  });

  it("leaves the estimate in place for a building that has no file or no route", async () => {
    const loadFile = fakeFiles({ "walk-times/index.json": index, "walk-times/main-quad.json": { meters: [null, 560] } });
    const loader = createWalkTimesLoader(loadFile);
    await loader.load("Main Quad", MAIN_QUAD, buildings);
    await loader.load("A building not in the index", siebel, buildings);
    expect(walkInfo(buildings[1], MAIN_QUAD).estimate).toBe(true);
    expect(walkInfo(buildings[0], siebel).estimate).toBe(true);
  });

  it("keeps working with estimates when the files can't load", async () => {
    const loader = createWalkTimesLoader(fakeFiles({}));
    await expect(loader.load("Main Quad", MAIN_QUAD, buildings)).resolves.toBeUndefined();
    expect(walkInfo(buildings[0], MAIN_QUAD).estimate).toBe(true);
  });
});
