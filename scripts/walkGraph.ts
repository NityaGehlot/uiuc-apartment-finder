/**
 * A map of everywhere a person can walk (sidewalks, paths, and streets from OpenStreetMap) and the
 * shortest walk along it, so walking times follow real streets without asking a routing service.
 */
import { type LatLng, straightLineMeters } from "../src/distance.ts";

/** One walkable line from OpenStreetMap: its points' ids (shared where lines meet) and their positions. */
export interface WalkWay {
  nodes: number[];
  geometry: { lat: number; lon: number }[];
}

export interface WalkGraph {
  positions: Map<number, LatLng>;
  neighbors: Map<number, { node: number; meters: number }[]>;
  /** The points in the largest connected piece, so nobody gets routed onto a path that goes nowhere. */
  connected: number[];
  /** The nearest connected point to each place asked about, kept because finding it is the slow part. */
  snaps: Map<string, { node: number; meters: number }>;
}

export function buildWalkGraph(ways: WalkWay[]): WalkGraph {
  const positions = new Map<number, LatLng>();
  const neighbors = new Map<number, { node: number; meters: number }[]>();
  const link = (from: number, to: number, meters: number) => {
    const list = neighbors.get(from) ?? [];
    list.push({ node: to, meters });
    neighbors.set(from, list);
  };
  for (const way of ways) {
    way.nodes.forEach((node, index) => {
      positions.set(node, { latitude: way.geometry[index].lat, longitude: way.geometry[index].lon });
      if (index > 0) {
        const previous = way.nodes[index - 1];
        const meters = straightLineMeters(positions.get(previous)!, positions.get(node)!);
        link(previous, node, meters);
        link(node, previous, meters);
      }
    });
  }
  return { positions, neighbors, connected: largestPiece(neighbors), snaps: new Map() };
}

function largestPiece(neighbors: WalkGraph["neighbors"]): number[] {
  const seen = new Set<number>();
  let largest: number[] = [];
  for (const start of neighbors.keys()) {
    if (seen.has(start)) {
      continue;
    }
    const piece = [start];
    seen.add(start);
    for (let index = 0; index < piece.length; index++) {
      for (const { node } of neighbors.get(piece[index]) ?? []) {
        if (!seen.has(node)) {
          seen.add(node);
          piece.push(node);
        }
      }
    }
    if (piece.length > largest.length) {
      largest = piece;
    }
  }
  return largest;
}

/** The connected point closest to a place, and the short straight walk to reach it (e.g. from a front door to the sidewalk). */
function snap(graph: WalkGraph, place: LatLng): { node: number; meters: number } {
  const key = `${place.latitude},${place.longitude}`;
  const known = graph.snaps.get(key);
  if (known) {
    return known;
  }
  let best = { node: graph.connected[0], meters: Infinity };
  for (const node of graph.connected) {
    const meters = straightLineMeters(place, graph.positions.get(node)!);
    if (meters < best.meters) {
      best = { node, meters };
    }
  }
  graph.snaps.set(key, best);
  return best;
}

/**
 * Shortest walking distance to every point from the nearest of several starting points, each with a head
 * start (e.g. the walk from a door to the sidewalk), and which start it came from (Dijkstra's algorithm
 * with a binary heap, started from all of them at once).
 */
function distancesFrom(graph: WalkGraph, starts: { node: number; meters: number; label: number }[]): { distances: Map<number, number>; labels: Map<number, number> } {
  const distances = new Map<number, number>();
  const labels = new Map<number, number>();
  const heap: [number, number][] = [];
  const push = (entry: [number, number]) => {
    heap.push(entry);
    let index = heap.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (heap[parent][0] <= heap[index][0]) {
        break;
      }
      [heap[parent], heap[index]] = [heap[index], heap[parent]];
      index = parent;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let index = 0;
      for (;;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        if (left < heap.length && heap[left][0] < heap[smallest][0]) {
          smallest = left;
        }
        if (right < heap.length && heap[right][0] < heap[smallest][0]) {
          smallest = right;
        }
        if (smallest === index) {
          break;
        }
        [heap[smallest], heap[index]] = [heap[index], heap[smallest]];
        index = smallest;
      }
    }
    return top;
  };
  for (const start of starts) {
    if (start.meters < (distances.get(start.node) ?? Infinity)) {
      distances.set(start.node, start.meters);
      labels.set(start.node, start.label);
      push([start.meters, start.node]);
    }
  }
  while (heap.length > 0) {
    const [distance, node] = pop();
    if (distance > (distances.get(node) ?? Infinity)) {
      continue; // An older, longer entry for a point already reached a shorter way.
    }
    for (const next of graph.neighbors.get(node) ?? []) {
      const through = distance + next.meters;
      if (through < (distances.get(next.node) ?? Infinity)) {
        distances.set(next.node, through);
        labels.set(next.node, labels.get(node)!);
        push([through, next.node]);
      }
    }
  }
  return { distances, labels };
}

/**
 * The walk in meters from each of `froms` to the closest of a building's entry points (its doors, or the
 * corners of its outline), and which entry point that is; null where there's no way there.
 */
export function walkToNearestEntry(graph: WalkGraph, froms: LatLng[], entries: LatLng[]): ({ meters: number; entry: number } | null)[] {
  const { distances, labels } = distancesFrom(
    graph,
    entries.map((entry, label) => ({ ...snap(graph, entry), label })),
  );
  return froms.map((from) => {
    const start = snap(graph, from);
    const along = distances.get(start.node);
    return along === undefined ? null : { meters: start.meters + along, entry: labels.get(start.node)! };
  });
}

/** The walk in meters from each of `froms` to one place, along the street map; null where there's no way there. */
export function walkMetersTo(graph: WalkGraph, froms: LatLng[], to: LatLng): (number | null)[] {
  return walkToNearestEntry(graph, froms, [to]).map((walk) => walk?.meters ?? null);
}
