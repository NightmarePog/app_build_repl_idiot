import { metres, SQUEEZE } from './place';
import { ROUTE_COORDS, ROUTE_STOPS, STOP_COORDS, type LngLat } from './routes.geo';

/** How far from a known street a stop may be to still be reached along it. */
const REACH = 150;

const length = (path: LngLat[]) =>
  path.slice(1).reduce((sum, point, index) => sum + metres(path[index], point), 0);

/** The closest point of a path: on the segment that starts at `index`. */
function closest(path: LngLat[], target: LngLat) {
  let best = { index: 0, at: path[0], distance: Infinity };
  for (let index = 0; index < path.length - 1; index++) {
    const [a, b] = [path[index], path[index + 1]];
    // Squeezed east to west like the map, so "closest" means closest on the ground.
    const dx = (b[0] - a[0]) * SQUEEZE;
    const dy = b[1] - a[1];
    const along = (target[0] - a[0]) * SQUEEZE * dx + (target[1] - a[1]) * dy;
    const share = Math.min(1, Math.max(0, along / (dx * dx + dy * dy || 1)));
    const at: LngLat = [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
    const distance = metres(at, target);
    if (distance < best.distance) best = { index, at, distance };
  }
  return best;
}

/** The shortest way between two stops along one of the routed streets, or null if none is near. */
function streetLeg(from: LngLat, to: LngLat): LngLat[] | null {
  const legs = Object.values(ROUTE_COORDS).flatMap((street) => {
    const [start, end] = [closest(street, from), closest(street, to)];
    if (start.distance > REACH || end.distance > REACH) return [];
    const forward =
      start.index < end.index ||
      (start.index === end.index &&
        metres(street[start.index], start.at) <= metres(street[start.index], end.at));
    const between = forward
      ? street.slice(start.index + 1, end.index + 1)
      : street.slice(end.index + 1, start.index + 1).reverse();
    return [[from, start.at, ...between, end.at, to]];
  });
  const shortest = legs.sort((a, b) => length(a) - length(b)).at(0);
  // A long way round by the only known street says less than a straight line.
  return shortest && length(shortest) <= 3 * metres(from, to) + 300 ? shortest : null;
}

const same = (a: LngLat, b: LngLat) => a[0] === b[0] && a[1] === b[1];

/**
 * The path of a line through its stops in travel order. A line as it was seeded keeps its routed
 * path; one edited or added in the administration follows the same streets where they pass its
 * stops and runs straight elsewhere.
 */
export function streetPath(stops: LngLat[]): LngLat[] {
  for (const [line, names] of Object.entries(ROUTE_STOPS))
    if (names.length === stops.length && names.every((n, i) => same(STOP_COORDS[n], stops[i])))
      return ROUTE_COORDS[line];
  const path = stops.slice(0, 1);
  for (let index = 1; index < stops.length; index++) {
    const [from, to] = [stops[index - 1], stops[index]];
    path.push(...(streetLeg(from, to)?.slice(1) ?? [to]));
  }
  return path.filter((point, index) => index === 0 || !same(point, path[index - 1]));
}
