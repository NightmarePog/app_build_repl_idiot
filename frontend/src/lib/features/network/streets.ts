import { LINE_IDS, LINES, POSITIONS, routeCoordinates } from './lines.svelte';
import { seededNear } from './place';
import type { LngLat } from './routes.geo';

/**
 * The base map is a real neighbourhood, but the campus is fictional, so real street names are
 * hidden and the streets the buses use get campus names instead. One name per leg between two
 * stops; legs shared by several lines keep the first name they were given.
 */
type StreetFeature = {
  type: 'Feature';
  properties: { name: string };
  geometry: { type: 'LineString'; coordinates: LngLat[] };
};

const NAMES: Record<string, string> = {
  'Turing Terminal|Ada Exchange': 'Turingova',
  'Ada Exchange|Pixel Park': 'Lovelaceové',
  'Pixel Park|Byte Square': 'Pixelová',
  'Byte Square|Stack Garden': 'Zásobníková',
  'Hopper Hall|Ada Exchange': 'Hopperové',
  'Ada Exchange|Compiler Court': 'Překladačová',
  'Compiler Court|Kernel Hub': 'Dijkstrova',
  'Kernel Hub|Syntax Square': 'Syntaktická',
  'Syntax Square|Lambda Lane': 'Lambdová',
  'Lambda Lane|Campus Gate': 'Kampusová',
  'Edison East|Notebook Quay': 'Edisonova',
  'Notebook Quay|Kernel Hub': 'Sešitové nábřeží',
  'Kernel Hub|Library Loop': 'Knihovní',
  'Library Loop|Byte Square': 'Knuthova',
  'Byte Square|Quantum Commons': 'Kvantová'
};

function nearestIndex(path: LngLat[], [x, y]: LngLat, from: number) {
  let best = from;
  let bestDistance = Infinity;
  for (let index = from; index < path.length; index++) {
    const distance = (path[index][0] - x) ** 2 + (path[index][1] - y) ** 2;
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  }
  return best;
}

/** Streets are named after the places they join, whatever the stops there are called now. */
const campusName = (stop: string) => seededNear(POSITIONS[stop]);

/** Empty until the network has loaded; lines without known geometry or stops are skipped. */
export function streetLabels(): { type: 'FeatureCollection'; features: StreetFeature[] } {
  const named = new Set<string>();
  const features: StreetFeature[] = [];
  for (const id of LINE_IDS) {
    const line = LINES[id];
    if (!line) continue;
    const path = routeCoordinates(id);
    const stops = line.stops.filter((name) => POSITIONS[name]);
    if (path.length < 2 || stops.length < 2) continue;
    let start = nearestIndex(path, POSITIONS[stops[0]], 0);
    for (let index = 1; index < stops.length; index++) {
      const end = nearestIndex(path, POSITIONS[stops[index]], start);
      const name = NAMES[`${campusName(stops[index - 1])}|${campusName(stops[index])}`];
      if (name && !named.has(name) && end - start >= 1) {
        named.add(name);
        features.push({
          type: 'Feature',
          properties: { name },
          geometry: { type: 'LineString', coordinates: path.slice(start, end + 1) }
        });
      }
      start = end;
    }
  }
  return { type: 'FeatureCollection', features };
}
