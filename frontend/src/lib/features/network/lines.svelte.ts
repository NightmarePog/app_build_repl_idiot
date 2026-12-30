import { browser } from '$app/environment';
import { getLine, getLines, type LineDetail, type LineRoute, type Stop } from '$lib/api/generated';
import { inkFor } from '$lib/features/lines/line-style';
import { mapPosition } from './place';
import { STOP_COORDS, type LngLat } from './routes.geo';
import { pathThrough, pointAlong } from './map-geometry';
import { streetPath } from './street-path';

/**
 * The transport network as served by the lines API: every line with its routes, loaded once
 * and shared by the map, menus, stop pages and footer. Lines are keyed by their public number
 * (what passengers see on the badge and what `?line=` carries in URLs).
 */
export type LineId = string;

export type Line = {
  /** Database id, used for /lines/:id. */
  apiId: number;
  number: string;
  name: string;
  type: string;
  color: string;
  ink: string;
  routes: LineRoute[];
  /** Outbound stop names in travel order; menus and street names read the line this way. */
  stops: string[];
  /** Stop sequences the map draws: one, or two when the way back leads through other stops. */
  runs: string[][];
  /** Every stop the line calls at in either direction. */
  serves: string[];
  /** Side of the street (in line widths) so lines sharing a road run side by side. */
  offset: number;
};

export const LINES: Record<LineId, Line> = $state({});
export const LINE_IDS: LineId[] = $state([]);

let status = $state<'idle' | 'loading' | 'ready' | 'failed'>('idle');
let pending: Promise<void> | null = null;

export function networkReady() {
  return status === 'ready';
}

export function networkFailed() {
  return status === 'failed';
}

/** Stop names of each direction worth drawing, outbound first; a plain return trip adds none. */
function runsOf(line: LineDetail): string[][] {
  const named = [...line.routes]
    .sort((a, b) => Number(b.bound === 'outbound') - Number(a.bound === 'outbound'))
    .map((route) => route.stops.map((stop) => stop.name));
  const back = (named[1] ?? []).toReversed();
  return back.join('\n') === named[0]?.join('\n') ? named.slice(0, 1) : named;
}

/** Full line details from the network load, so a line page can open without waiting. */
// eslint-disable-next-line svelte/prefer-svelte-reactivity -- filled once with LINES, which is the reactive part.
const DETAILS = new Map<number, LineDetail>();
export function lineDetail(id: number): LineDetail | null {
  return DETAILS.get(id) ?? null;
}

function apply(details: LineDetail[]) {
  DETAILS.clear();
  for (const line of details) DETAILS.set(line.id, line);
  for (const key of Object.keys(LINES)) delete LINES[key];
  const middle = (details.length - 1) / 2;
  details.forEach((line, index) => {
    const runs = runsOf(line);
    LINES[line.number] = {
      apiId: line.id,
      number: line.number,
      name: line.name,
      type: line.type,
      color: line.color,
      ink: inkFor(line.color),
      routes: line.routes,
      stops: runs[0] ?? [],
      runs,
      serves: [...new Set(runs.flat())],
      offset: index - middle
    };
  });
  LINE_IDS.splice(0, LINE_IDS.length, ...details.map((line) => line.number));
}

/** Counts the changes made in the administration; an answer from before one is out of date. */
let generation = 0;

/** Fetches the network once; later calls reuse the result or the request in flight. */
export function loadNetwork(): Promise<void> {
  if (!browser) return Promise.resolve();
  if (pending) return pending;
  if (status === 'ready') return Promise.resolve();
  return request();
}

/** `quiet` keeps the network there is until another one arrives, also when none does. */
function request(quiet = false): Promise<void> {
  if (!quiet) status = 'loading';
  const signal = AbortSignal.timeout(10_000);
  const asked = generation;
  const answer = (async () => {
    try {
      const { data } = await getLines({ throwOnError: true, signal });
      // The list carries no routes; there are only a handful of lines, so fetch details together.
      const details = await Promise.all(
        data.map(async (line) => {
          const { data: detail } = await getLine({
            path: { id: line.id },
            throwOnError: true,
            signal
          });
          return detail;
        })
      );
      if (asked !== generation) return;
      // The same network again must not make the map draw it anew.
      if (JSON.stringify(details) !== JSON.stringify([...DETAILS.values()])) apply(details);
      status = 'ready';
    } catch {
      if (asked === generation && !quiet) status = 'failed';
    } finally {
      if (asked === generation) pending = null;
    }
  })();
  pending = answer;
  return answer;
}

/** After a change in the administration, or quietly when somebody comes back to the window. */
export function refreshNetwork(quiet = false): Promise<void> {
  if (status === 'idle') return Promise.resolve();
  generation++;
  return request(quiet && status === 'ready');
}

/**
 * Stop positions on the map by stop name: the seeded ones until the stops arrive from the API,
 * then where their coordinates put them. A stop without coordinates has no entry.
 */
export const POSITIONS: Record<string, LngLat> = $state({ ...STOP_COORDS });

/** Called with every stop list that arrives. */
export function placeStops(stops: Stop[]) {
  for (const name of Object.keys(POSITIONS)) delete POSITIONS[name];
  for (const { name, x, y } of stops) {
    const at = mapPosition(x, y);
    if (at) POSITIONS[name] = at;
  }
}

const placed = (names: string[]) => names.map((name) => POSITIONS[name]).filter(Boolean);

/** Street geometry for the line, through its current stops (see streetPath). */
export function routeCoordinates(id: LineId): LngLat[] {
  return streetPath(placed(LINES[id]?.stops ?? []));
}

/** Everything the map draws for the line: also the way back where it leads elsewhere. */
export function lineCoordinates(id: LineId): LngLat[][] {
  return (LINES[id]?.runs ?? [])
    .map((names) => streetPath(placed(names)))
    .filter((path) => path.length > 1);
}

export function linesOf(name: string): LineId[] {
  return LINE_IDS.filter((id) => LINES[id].serves.includes(name));
}

/** First line serving the stop, used for its colour; null when it is on no known line. */
export function primaryLine(name: string): LineId | null {
  return linesOf(name)[0] ?? null;
}

export function isTransfer(name: string) {
  return linesOf(name).length > 1;
}

export function describeStop(name: string) {
  const lines = linesOf(name);
  if (lines.length > 1) return 'Přestupní zastávka';
  if (lines.length === 1) return `Linka ${lines[0]}`;
  return 'Zastávka';
}

export function neighboursOf(name: string) {
  const result: string[] = [];
  for (const id of LINE_IDS) {
    for (const stops of LINES[id].runs) {
      const index = stops.indexOf(name);
      if (index < 0) continue;
      if (stops[index - 1]) result.push(stops[index - 1]);
      if (stops[index + 1]) result.push(stops[index + 1]);
    }
  }
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- local lookup, not state.
  return [...new Set(result)];
}

/** Street path of a line through the named stops, in their order (so direction arrows point right). */
export function linePath(id: LineId, names: string[]): LngLat[] {
  const run = LINES[id]?.runs.find((stops) => names.every((name) => stops.includes(name)));
  return pathThrough(streetPath(placed(run ?? names)), placed(names));
}

/**
 * Where a bus is on the map: at stop `index` of `names`, or `share` of the way to the next one
 * (the shape `tripPosition` returns).
 */
export function busAt(
  id: LineId,
  names: string[],
  position: { kind: 'at' | 'between'; index: number; share: number } | null
): LngLat | null {
  if (!position) return null;
  const here = POSITIONS[names[position.index]];
  if (position.kind === 'at' || !names[position.index + 1]) return here ?? null;
  return pointAlong(linePath(id, names.slice(position.index, position.index + 2)), position.share);
}
