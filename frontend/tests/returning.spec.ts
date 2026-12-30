import { expect, test, type Page } from '@playwright/test';
import type { LineDetail } from '../src/lib/api/generated';
import { mockBrandAssets } from './fixtures/assets';
import { mockNetwork, seedDetails } from './fixtures/network';
import { createStop } from './fixtures/stops';

/** A window left open while the administration changes things in another one. */
const lineB = (Object.values(seedDetails) as LineDetail[]).find((line) => line.number === 'B')!;
const [origin, middle] = lineB.routes[0].stops;
const destination = lineB.routes[0].stops.at(-1)!;
const summary = ({ id, name }: { id: number; name: string }) => ({ id, name, image_url: null });
const line = { id: lineB.id, number: 'B', name: lineB.name, type: 'bus', color: lineB.color };

async function mockApi(page: Page) {
  const state = {
    down: false,
    lines: Object.values(seedDetails) as LineDetail[],
    stops: [createStop(middle.id, { name: middle.name })],
    /** Trip id to its departure. */
    trips: { 1: '10:00', 2: '12:00' } as Record<number, string>
  };
  const trip = (id: number) => ({
    id,
    route_id: lineB.routes[0].id,
    line,
    direction: 'outbound',
    origin: summary(origin),
    destination: summary(destination),
    departure_time: state.trips[id],
    departure_day_offset: 0,
    block_ref: null
  });
  const ids = () => Object.keys(state.trips).map(Number);
  const time = (value: string) => ({
    arrival_time: value,
    arrival_day_offset: 0,
    departure_time: value,
    departure_day_offset: 0
  });
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    const id = Number(/^\/\w+\/(\d+)/.exec(path)?.[1]);
    if (state.down) return route.fulfill({ status: 503, json: { error: 'Unavailable' } });
    const found = (json: unknown) =>
      json ? route.fulfill({ json }) : route.fulfill({ status: 404, json: { error: 'Not found' } });
    if (path === '/lines') return found(state.lines);
    if (path === '/stops') return found(state.stops);
    if (/^\/lines\/\d+\/trips$/.test(path)) return found(id === line.id ? ids().map(trip) : []);
    if (/^\/lines\/\d+$/.test(path)) return found(state.lines.find((item) => item.id === id));
    if (/^\/stops\/\d+\/departures$/.test(path))
      return found(
        ids().map((tripId) => ({
          trip_id: tripId,
          line,
          direction: 'outbound',
          destination: summary(destination),
          ...time(state.trips[tripId])
        }))
      );
    if (/^\/stops\/\d+$/.test(path)) return found(state.stops.find((item) => item.id === id));
    if (/^\/trips\/\d+$/.test(path))
      return found(
        state.trips[id] && {
          ...trip(id),
          stops: lineB.routes[0].stops.map((stop, index) => ({
            stop: summary(stop),
            stop_order: index + 1,
            ...time(state.trips[id])
          }))
        }
      );
    return route.fallback();
  });
  return state;
}

/** Repeated, because data loaded a moment ago is not asked for again. */
const comeBack = (page: Page, check: () => Promise<void>) =>
  expect(async () => {
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await check();
  }).toPass({ timeout: 10_000 });
const soon = { timeout: 1_000 };

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-30T08:00:00') });
  await mockBrandAssets(page);
  await mockNetwork(page);
});

test('a new line and stop appear in the window left open', async ({ page }) => {
  const api = await mockApi(page);
  await page.goto('/lines');
  await expect(page.getByRole('link', { name: /Linka B/ }).first()).toBeVisible();
  api.lines = [...api.lines, { ...lineB, id: 40, number: 'T1', name: 'Zkušební linka' }];
  api.stops = [...api.stops, createStop(90, { name: 'Zkušební zastávka' })];
  await comeBack(page, () => expect(page.getByText('Zkušební linka').first()).toBeVisible(soon));
  await page.goto('/stops');
  await expect(page.getByText('Zkušební zastávka').first()).toBeVisible();
  api.stops = api.stops.slice(0, 1);
  await comeBack(page, () => expect(page.getByText('Zkušební zastávka')).toHaveCount(0, soon));
});

test('departures follow a changed and a deleted trip', async ({ page }) => {
  const api = await mockApi(page);
  await page.goto(`/stops/${middle.id}`);
  await expect(page.getByText('10:00').first()).toBeVisible();
  api.trips = { 1: '10:07' };
  await comeBack(page, () => expect(page.getByText('10:07').first()).toBeVisible(soon));
  await expect(page.getByText('12:00')).toHaveCount(0);
});

test('an open trip shows its new times and then that it is gone', async ({ page }) => {
  const api = await mockApi(page);
  await page.goto('/trips/1');
  await expect(page.getByText('10:00').first()).toBeVisible();
  api.trips = { 1: '10:07' };
  await comeBack(page, () => expect(page.getByText('10:07').first()).toBeVisible(soon));
  api.trips = {};
  await comeBack(page, () =>
    expect(page.getByRole('heading', { name: 'Spoj nebyl nalezen' })).toBeVisible(soon)
  );
});

test('a deleted line and stop are gone from their open pages', async ({ page }) => {
  const api = await mockApi(page);
  await page.goto(`/lines/${lineB.id}`);
  await expect(page.getByRole('heading', { level: 1, name: lineB.name })).toBeVisible();
  api.lines = api.lines.filter((item) => item.id !== lineB.id);
  await comeBack(page, () =>
    expect(page.getByRole('heading', { name: 'Linka nebyla nalezena' })).toBeVisible(soon)
  );
  await page.goto(`/stops/${middle.id}`);
  await expect(page.getByRole('heading', { level: 1, name: middle.name })).toBeVisible();
  api.stops = [];
  await comeBack(page, () =>
    expect(page.getByRole('heading', { name: 'Zastávka nebyla nalezena' })).toBeVisible(soon)
  );
});

test('coming back without a connection takes nothing away', async ({ page }) => {
  const api = await mockApi(page);
  await page.goto(`/lines/${lineB.id}`);
  await expect(page.getByText('10:00').first()).toBeVisible();
  api.down = true;
  let asked = 0;
  page.on('response', (response) => {
    if (response.status() === 503) asked++;
  });
  await comeBack(page, async () => expect(asked).toBeGreaterThan(3));
  await expect(page.getByRole('heading', { level: 1, name: lineB.name })).toBeVisible();
  await expect(page.getByText('10:00').first()).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});
