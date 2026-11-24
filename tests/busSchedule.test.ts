import { describe, expect, it } from "vitest";
import { buildBusSchedule, parseCsv } from "../scripts/gtfs.ts";

// A tiny schedule in MTD's format: one route, three stops, three trips on two kinds of days.
const files = {
  "routes.txt": "route_id,route_short_name,route_long_name,route_color\nILLINI,22,Illini,5a1d5a\n",
  "stops.txt": 'stop_id,stop_name,stop_lat,stop_lon\nGW:1,"Green & Wright (NE Corner)",40.1009,-88.23\nMID:1,Halfway,40.11,-88.23\nIU:2,"Illini Union, South",40.1191,-88.23\nUNUSED,Never Served,40.2,-88.2\n',
  "trips.txt": "route_id,service_id,trip_id,trip_headsign,shape_id\nILLINI,WEEKDAY,t1,North,s1\nILLINI,WEEKDAY,t2,North,s1\nILLINI,SAT,t3,North,s1\n",
  "stop_times.txt": [
    "trip_id,arrival_time,departure_time,stop_id,stop_sequence",
    "t1,08:00:00,08:00:00,GW:1,1",
    "t1,08:05:00,08:05:00,MID:1,2",
    "t1,08:10:00,08:10:00,IU:2,3",
    "t2,08:20:00,08:20:00,GW:1,1",
    "t2,08:25:00,08:25:00,MID:1,2",
    "t2,08:30:00,08:30:00,IU:2,3",
    // Saturday's bus takes longer in the middle, so it's its own pattern.
    "t3,10:00:00,10:00:00,GW:1,1",
    "t3,10:07:00,10:07:00,MID:1,2",
    "t3,10:12:00,10:12:00,IU:2,3",
  ].join("\n"),
  "calendar_dates.txt": "service_id,date,exception_type\nWEEKDAY,20260810,1\nWEEKDAY,20260811,1\nSAT,20260815,1\nWEEKDAY,20260812,2\n",
  "shapes.txt": [
    "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence",
    "s1,40.1009,-88.23,1",
    "s1,40.105,-88.23,2",
    "s1,40.11,-88.23,3",
    "s1,40.115,-88.23,4",
    "s1,40.1191,-88.23,5",
  ].join("\n"),
};

describe("reading MTD's schedule files", () => {
  it("reads quoted values with commas in them", () => {
    expect(parseCsv('a,b\n"x, y",2\n')).toEqual([{ a: "x, y", b: "2" }]);
  });

  it("names each route the way riders know it, with its color", () => {
    expect(buildBusSchedule(files).routes).toEqual([["22 Illini", "#5a1d5a"]]);
  });

  it("keeps only stops a bus serves, with short names", () => {
    const { stops } = buildBusSchedule(files);
    expect(stops.map(([name]) => name)).toEqual(["Green & Wright", "Halfway", "Illini Union, South"]);
  });

  it("groups trips that stop at the same stops with the same timing", () => {
    const { patterns, stops } = buildBusSchedule(files);
    expect(patterns).toHaveLength(2);
    const weekday = patterns.find((pattern) => pattern.trips.length === 2)!;
    expect(weekday.stops.map((stop) => stops[stop][0])).toEqual(["Green & Wright", "Halfway", "Illini Union, South"]);
    expect(weekday.offsets).toEqual([0, 5, 10]);
    expect(weekday.trips.map(([start]) => start)).toEqual([480, 500]);
    expect(patterns.find((pattern) => pattern.trips.length === 1)!.offsets).toEqual([0, 7, 12]);
  });

  it("knows which days each trip runs, counting removed days", () => {
    const schedule = buildBusSchedule(files);
    expect(schedule.feedStart).toBe("2026-08-10");
    expect(schedule.feedEnd).toBe("2026-08-15");
    const weekday = schedule.patterns.find((pattern) => pattern.trips.length === 2)!;
    // August 10 and 11 (days 0 and 1); August 12 was removed.
    expect(schedule.services[weekday.trips[0][1]]).toEqual([0, 1]);
  });

  it("keeps the bus's path along the streets, and where each stop is on it", () => {
    const { patterns, shapes } = buildBusSchedule(files);
    const shape = shapes[patterns[0].shape];
    // A straight street needs only its ends, plus the points the stops sit on.
    expect(shape[0]).toEqual([-88.23, 40.1009]);
    expect(shape.at(-1)).toEqual([-88.23, 40.1191]);
    expect(patterns[0].shapeAt.map((index) => shape[index])).toEqual([
      [-88.23, 40.1009],
      [-88.23, 40.11],
      [-88.23, 40.1191],
    ]);
  });
});
