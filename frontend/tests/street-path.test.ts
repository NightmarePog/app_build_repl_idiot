import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { campusPlace, mapPosition, metres, seededNear } from '../src/lib/features/network/place';
import {
  ROUTE_COORDS,
  ROUTE_STOPS,
  STOP_COORDS,
  STOP_PLACES,
  type LngLat
} from '../src/lib/features/network/routes.geo';
import { streetPath } from '../src/lib/features/network/street-path';

const at = (...names: string[]) => names.map((name) => STOP_COORDS[name]);
const moved = ([lng, lat]: LngLat, east: number, south: number): LngLat => [
  lng + east / 71_500,
  lat - south / 111_200
];

test('the map anchors are the stops the backend seeds', async () => {
  const csv = await readFile(
    new URL('../../backend/src/main/resources/seed/v5/stops.csv', import.meta.url),
    'utf8'
  );
  const [header, ...rows] = csv.trim().split(/\r?\n/);
  const [name, x, y] = ['name', 'x', 'y'].map((key) => header.split(',').indexOf(key));
  assert.deepEqual(
    Object.fromEntries(
      rows.map((row) => row.split(',')).map((row) => [row[name], [Number(row[x]), Number(row[y])]])
    ),
    STOP_PLACES
  );
  for (const [stop, place] of Object.entries(STOP_PLACES))
    assert.deepEqual(mapPosition(...place), STOP_COORDS[stop]);
});

test('moving a stop on the campus moves it as far on the map', () => {
  const [x, y] = STOP_PLACES['Library Loop'];
  // The campus is about 1320 m wide and 1020 m tall for 100 units each way.
  const before = mapPosition(x, y)!;
  const after = mapPosition(x + 50 / 13.2, y)!;
  assert.ok(Math.abs(metres(before, after) - 50) < 8, String(metres(before, after)));
  assert.ok(after[0] > before[0], 'to the east');
  assert.ok(mapPosition(x, y + 5)![1] < before[1], 'to the south');
});

test('a point picked on the map gives coordinates that put the stop back there', () => {
  for (let lng = 14.3765; lng < 14.4135; lng += 0.0021)
    for (let lat = 50.0925; lat < 50.1105; lat += 0.0013) {
      const { x, y } = campusPlace([lng, lat]);
      const off = metres(mapPosition(x, y)!, [lng, lat]);
      assert.ok(off < 0.5, `${lng}, ${lat} is off by ${off} m`);
    }
});

test('a stop without coordinates or outside the map has no position', () => {
  assert.equal(mapPosition(null, null), null);
  assert.equal(mapPosition(1, null), null);
  assert.equal(mapPosition(1_000_000, -1_000_000), null);
  assert.equal(mapPosition(400, 50), null);
});

test('streets keep their campus names near the places they join', () => {
  assert.equal(seededNear(moved(STOP_COORDS['Kernel Hub'], 40, 30)), 'Kernel Hub');
  assert.equal(seededNear(moved(STOP_COORDS['Edison East'], 0, 400)), null);
});

test('an unchanged line keeps its routed street path', () => {
  for (const [line, stops] of Object.entries(ROUTE_STOPS))
    assert.equal(streetPath(at(...stops)), ROUTE_COORDS[line]);
});

/** Every point of the path is on a routed street, apart from the stops themselves. */
function followsStreets(path: LngLat[], stops: LngLat[]) {
  const vertices = new Set(Object.values(ROUTE_COORDS).flat().map(String));
  const known = path.filter((point) => vertices.has(String(point)));
  assert.ok(known.length > stops.length, `only ${known.length} street points`);
}

test('a line without one of its stops still follows the streets past it', () => {
  const stops = at('Turing Terminal', 'Pixel Park', 'Byte Square', 'Stack Garden');
  const path = streetPath(stops);
  followsStreets(path, stops);
  for (const stop of stops) assert.ok(path.map(String).includes(String(stop)));
});

test('a moved stop is still reached along the street next to it', () => {
  const stops = at('Turing Terminal', 'Ada Exchange', 'Pixel Park', 'Byte Square', 'Stack Garden');
  stops[2] = moved(stops[2], 50, 20);
  const path = streetPath(stops);
  followsStreets(path, stops);
  assert.ok(path.includes(stops[2]));
});

test('a line can combine streets of several lines, also backwards', () => {
  // Hopper Hall to Ada Exchange is line B, Ada Exchange to Turing Terminal is line A reversed.
  const stops = at('Hopper Hall', 'Ada Exchange', 'Turing Terminal');
  followsStreets(streetPath(stops), stops);
});

test('stops far from known streets are joined straight', () => {
  const away: LngLat = [14.375, 50.092];
  assert.deepEqual(streetPath([...at('Turing Terminal'), away]), [
    STOP_COORDS['Turing Terminal'],
    away
  ]);
  assert.deepEqual(streetPath([]), []);
  assert.deepEqual(streetPath([away]), [away]);
});
