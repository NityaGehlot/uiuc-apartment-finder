import type { BusPattern, BusSchedule } from "../src/busPlanner.ts";

/**
 * Turns MTD's published schedule (GTFS: text files of routes, stops, trips, and stop times) into the
 * small file the app reads, public/data/bus-schedule.json. Trips that stop at the same stops with the
 * same timing are kept once with their start times, and each bus's path is simplified.
 */

type Row = Record<string, string>;

/** Rows of a CSV file with a header line; values in quotes may contain commas. */
export function parseCsv(text: string): Row[] {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((line) => line.trim() !== "");
  const split = (line: string): string[] => {
    const values: string[] = [];
    let value = "";
    let quoted = false;
    for (let index = 0; index < line.length; index += 1) {
      const character = line[index];
      if (character === '"') {
        if (quoted && line[index + 1] === '"') {
          value += '"';
          index += 1;
        } else {
          quoted = !quoted;
        }
      } else if (character === "," && !quoted) {
        values.push(value);
        value = "";
      } else {
        value += character;
      }
    }
    values.push(value);
    return values;
  };
  const [header, ...rows] = lines.map(split);
  return rows.map((values) => Object.fromEntries(header.map((name, index) => [name, values[index] ?? ""])));
}

const minutesOf = (time: string) => {
  const [hours, minutes, seconds] = time.split(":").map(Number);
  return Math.round(hours * 60 + minutes + seconds / 60);
};
const isoOf = (date: string) => `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`;
const DAY_MS = 24 * 60 * 60 * 1000;
const dayNumber = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / DAY_MS;
/** Five decimal places is about 1 m, plenty for a stop or a street. */
const roundDegrees = (degrees: number) => Math.round(degrees * 1e5) / 1e5;
/** About 3 m: close enough to the street that a simplified path still follows it. */
const SIMPLIFY_DEGREES = 0.00003;

/** Douglas-Peucker: drops points that lie within the tolerance of the line between their neighbors, always keeping `keep`. */
function simplify(points: [number, number][], keep: Set<number>): number[] {
  const kept = new Set([0, points.length - 1, ...keep]);
  const anchors = [...kept].sort((a, b) => a - b);
  const reduce = (first: number, last: number) => {
    const [ax, ay] = points[first];
    const [bx, by] = points[last];
    const length = Math.hypot(bx - ax, by - ay);
    let farthest = -1;
    let farthestDistance = SIMPLIFY_DEGREES;
    for (let index = first + 1; index < last; index += 1) {
      const [px, py] = points[index];
      const distance = length === 0 ? Math.hypot(px - ax, py - ay) : Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / length;
      if (distance > farthestDistance) {
        farthest = index;
        farthestDistance = distance;
      }
    }
    if (farthest >= 0) {
      kept.add(farthest);
      reduce(first, farthest);
      reduce(farthest, last);
    }
  };
  for (let index = 1; index < anchors.length; index += 1) {
    reduce(anchors[index - 1], anchors[index]);
  }
  return [...kept].sort((a, b) => a - b);
}

/** Where each stop sits on a path: the closest point, moving forward only (a route can pass a spot twice). */
function placeOnShape(shape: [number, number][], stops: [number, number][]): number[] {
  let from = 0;
  return stops.map(([longitude, latitude]) => {
    let best = from;
    for (let index = from; index < shape.length; index += 1) {
      if (Math.hypot(shape[index][0] - longitude, shape[index][1] - latitude) < Math.hypot(shape[best][0] - longitude, shape[best][1] - latitude)) {
        best = index;
      }
    }
    from = best;
    return best;
  });
}

export function buildBusSchedule(files: Record<string, string>): BusSchedule {
  const read = (name: string) => parseCsv(files[name] ?? "");

  // Which days each service runs. MTD lists them day by day; a removed day (type 2) takes one away.
  const serviceDates = new Map<string, Set<string>>();
  const daysOf = (service: string) => serviceDates.get(service) ?? serviceDates.set(service, new Set()).get(service)!;
  for (const row of read("calendar.txt")) {
    const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
    for (let day = dayNumber(isoOf(row.start_date)); day <= dayNumber(isoOf(row.end_date)); day += 1) {
      if (row[weekdays[new Date(day * DAY_MS).getUTCDay()]] === "1") {
        daysOf(row.service_id).add(new Date(day * DAY_MS).toISOString().slice(0, 10));
      }
    }
  }
  const exceptions = read("calendar_dates.txt");
  for (const row of exceptions.filter((each) => each.exception_type === "1")) {
    daysOf(row.service_id).add(isoOf(row.date));
  }
  for (const row of exceptions.filter((each) => each.exception_type === "2")) {
    daysOf(row.service_id).delete(isoOf(row.date));
  }
  const allDates = [...serviceDates.values()].flatMap((dates) => [...dates]).sort();
  const feedStart = allDates[0];
  const feedEnd = allDates[allDates.length - 1];

  const routeRows = read("routes.txt");
  const routeIndex = new Map(routeRows.map((row, index) => [row.route_id, index]));
  const routes = routeRows.map((row): [string, string] => [
    [row.route_short_name, row.route_long_name].filter(Boolean).join(" "),
    `#${(row.route_color || "1d4ed8").toLowerCase()}`,
  ]);

  const stopRows = new Map(read("stops.txt").map((row) => [row.stop_id, row]));
  const trips = new Map(read("trips.txt").map((row) => [row.trip_id, row]));
  const stopTimes = new Map<string, { stop: string; sequence: number; minutes: number }[]>();
  for (const row of read("stop_times.txt")) {
    const list = stopTimes.get(row.trip_id) ?? stopTimes.set(row.trip_id, []).get(row.trip_id)!;
    list.push({ stop: row.stop_id, sequence: Number(row.stop_sequence), minutes: minutesOf(row.departure_time || row.arrival_time) });
  }

  const shapePoints = new Map<string, { sequence: number; point: [number, number] }[]>();
  for (const row of read("shapes.txt")) {
    const list = shapePoints.get(row.shape_id) ?? shapePoints.set(row.shape_id, []).get(row.shape_id)!;
    list.push({ sequence: Number(row.shape_pt_sequence), point: [Number(row.shape_pt_lon), Number(row.shape_pt_lat)] });
  }
  const fullShapes = new Map([...shapePoints].map(([id, points]) => [id, points.sort((a, b) => a.sequence - b.sequence).map((each) => each.point)]));

  // Group trips by route, direction, stops, and timing.
  const services: string[] = [];
  const serviceIndex = (id: string) => (services.includes(id) ? services.indexOf(id) : services.push(id) - 1);
  const groups = new Map<string, { trip: Row; stops: string[]; offsets: number[]; starts: [number, number][] }>();
  for (const [tripId, times] of stopTimes) {
    const trip = trips.get(tripId);
    if (!trip || !routeIndex.has(trip.route_id) || times.length < 2) {
      continue;
    }
    times.sort((a, b) => a.sequence - b.sequence);
    const start = times[0].minutes;
    const stops = times.map((each) => each.stop);
    const offsets = times.map((each) => each.minutes - start);
    const key = [trip.route_id, trip.trip_headsign, trip.shape_id, stops.join(" "), offsets.join(" ")].join("|");
    const group = groups.get(key) ?? groups.set(key, { trip, stops, offsets, starts: [] }).get(key)!;
    group.starts.push([start, serviceIndex(trip.service_id)]);
  }

  // Only stops a bus serves, named without MTD's corner notes: "Green & Wright (NE Corner)" → "Green & Wright".
  const usedStops = [...new Set([...groups.values()].flatMap((group) => group.stops))];
  const stopIndex = new Map(usedStops.map((id, index) => [id, index]));
  const stops = usedStops.map((id): [string, number, number] => {
    const row = stopRows.get(id)!;
    return [row.stop_name.replace(/\s*\([^)]*\)\s*$/, "").trim(), roundDegrees(Number(row.stop_lat)), roundDegrees(Number(row.stop_lon))];
  });

  // Each path once, simplified, keeping the points the stops sit on.
  const shapeIds = [...new Set([...groups.values()].map((group) => group.trip.shape_id))].filter((id) => fullShapes.has(id));
  const stopPlacesOnShape = new Map<string, number[]>();
  const keepOnShape = new Map(shapeIds.map((id) => [id, new Set<number>()]));
  for (const [key, group] of groups) {
    const shape = fullShapes.get(group.trip.shape_id);
    if (shape) {
      const places = placeOnShape(shape, group.stops.map((id) => [Number(stopRows.get(id)!.stop_lon), Number(stopRows.get(id)!.stop_lat)]));
      stopPlacesOnShape.set(key, places);
      places.forEach((place) => keepOnShape.get(group.trip.shape_id)!.add(place));
    }
  }
  const shapes: [number, number][][] = [];
  const simplified = new Map<string, { index: number; position: Map<number, number> }>();
  for (const id of shapeIds) {
    const points = fullShapes.get(id)!;
    const kept = simplify(points, keepOnShape.get(id)!);
    simplified.set(id, { index: shapes.length, position: new Map(kept.map((original, position) => [original, position])) });
    shapes.push(kept.map((index) => [roundDegrees(points[index][0]), roundDegrees(points[index][1])]));
  }

  const patterns: BusPattern[] = [];
  for (const [key, group] of groups) {
    const shape = simplified.get(group.trip.shape_id);
    const places = stopPlacesOnShape.get(key);
    // A trip without a path is drawn straight from stop to stop.
    const straight = () => {
      shapes.push(group.stops.map((id) => [roundDegrees(Number(stopRows.get(id)!.stop_lon)), roundDegrees(Number(stopRows.get(id)!.stop_lat))]));
      return { shape: shapes.length - 1, shapeAt: group.stops.map((_stop, index) => index) };
    };
    const onShape = shape && places ? { shape: shape.index, shapeAt: places.map((place) => shape.position.get(place)!) } : straight();
    patterns.push({
      route: routeIndex.get(group.trip.route_id)!,
      headsign: group.trip.trip_headsign,
      stops: group.stops.map((id) => stopIndex.get(id)!),
      offsets: group.offsets,
      ...onShape,
      trips: group.starts.sort((a, b) => a[0] - b[0]),
    });
  }

  const startDay = dayNumber(feedStart);
  return {
    feedStart,
    feedEnd,
    stops,
    routes,
    services: services.map((id) => [...(serviceDates.get(id) ?? [])].map((date) => dayNumber(date) - startDay).sort((a, b) => a - b)),
    shapes,
    patterns,
  };
}
