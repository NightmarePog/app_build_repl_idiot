import { MAX_BOUNDS } from './campus';
import { STOP_COORDS, STOP_PLACES, type LngLat } from './routes.geo';

/**
 * Where a stop is on the map, from its campus coordinates (x to the east, y to the south, about
 * 100 units each way). The campus frame lies over Dejvice in a straight line; the seeded stops
 * were then moved up to 70 m to the nearest street. Any other point is moved by what the seeded
 * stops around it were, the nearest ones most, so moving a stop by 50 m moves it by 50 m here.
 */
const WEST = 14.3855;
const EAST = 14.404;
const NORTH = 50.1067;
const SOUTH = 50.0975;
/** Metres per degree at this latitude. */
const LNG_M = 71_500;
const LAT_M = 111_200;

const frame = (x: number, y: number): LngLat => [
  WEST + (x / 100) * (EAST - WEST),
  NORTH + (y / 100) * (SOUTH - NORTH)
];

/** How much shorter a degree east is than a degree north here. */
export const SQUEEZE = LNG_M / LAT_M;

export const metres = (a: LngLat, b: LngLat) =>
  Math.hypot((a[0] - b[0]) * LNG_M, (a[1] - b[1]) * LAT_M);

const ANCHORS = Object.entries(STOP_PLACES).map(([name, place]) => {
  const at = frame(...place);
  const real = STOP_COORDS[name];
  return { place, at, real, shift: [real[0] - at[0], real[1] - at[1]] };
});

function toMap(x: number, y: number): LngLat {
  const seeded = ANCHORS.find(({ place }) => place[0] === x && place[1] === y);
  if (seeded) return seeded.real;
  const at = frame(x, y);
  let total = 0;
  const shift = [0, 0];
  for (const anchor of ANCHORS) {
    const weight = 1 / Math.max(metres(at, anchor.at), 0.01) ** 3;
    total += weight;
    shift[0] += weight * anchor.shift[0];
    shift[1] += weight * anchor.shift[1];
  }
  return [at[0] + shift[0] / total, at[1] + shift[1] / total];
}

/** Null when the stop has no coordinates or lies outside the area the map covers. */
export function mapPosition(x: number | null, y: number | null): LngLat | null {
  if (x === null || y === null) return null;
  const at = toMap(x, y);
  const [[west, south], [east, north]] = MAX_BOUNDS;
  return at[0] > west && at[0] < east && at[1] > south && at[1] < north ? at : null;
}

/** Campus coordinates of a point picked on the map, to 0.01 (about 10 cm). */
export function campusPlace(target: LngLat): { x: number; y: number } {
  let x = ((target[0] - WEST) / (EAST - WEST)) * 100;
  let y = ((target[1] - NORTH) / (SOUTH - NORTH)) * 100;
  // The shift changes slowly, so walking back by what is left over settles within a few steps.
  for (let step = 0; step < 60; step++) {
    const at = toMap(x, y);
    if (metres(at, target) < 0.05) break;
    x += (0.7 * (target[0] - at[0]) * 100) / (EAST - WEST);
    y += (0.7 * (target[1] - at[1]) * 100) / (SOUTH - NORTH);
  }
  const round = (value: number) => Math.round(value * 100) / 100;
  return { x: round(x), y: round(y) };
}

/** The seeded stop this position belongs to (within 100 m); its streets carry campus names. */
export function seededNear(at: LngLat): string | null {
  const nearest = Object.entries(STOP_COORDS)
    .map(([name, seeded]) => ({ name, distance: metres(at, seeded) }))
    .sort((a, b) => a.distance - b.distance)[0];
  return nearest.distance <= 100 ? nearest.name : null;
}
