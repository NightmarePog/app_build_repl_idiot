import { expect, test, type Page } from '@playwright/test';
import type { LineDetail, TripDetail, TripInput } from '../src/lib/api/generated';
import { logIn, mockAuth, nav, notice } from './fixtures/admin';
import { mockBrandAssets } from './fixtures/assets';
import { mockNetwork, seedDetails } from './fixtures/network';

const lines = Object.values(seedDetails) as LineDetail[];
const lineB = lines.find((line) => line.number === 'B')!;
const routeB = lineB.routes[0];

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const clock = (at: number) =>
  `${String(Math.floor(at / 60) % 24).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;

/** A trip as the API returns it, from what was sent. */
function tripOf(id: number, input: TripInput): TripDetail {
  const line = lines.find((item) => item.routes.some((route) => route.id === input.route_id))!;
  const route = line.routes.find((item) => item.id === input.route_id)!;
  const summary = (index: number) => ({
    id: route.stops.at(index)!.id,
    name: route.stops.at(index)!.name,
    image_url: null
  });
  const stops = input.stops.map((sent, index) => ({
    arrival_time: sent.arrival_time,
    arrival_day_offset: sent.arrival_day_offset,
    departure_time: sent.departure_time,
    departure_day_offset: sent.departure_day_offset,
    stop: summary(index),
    stop_order: index + 1
  }));
  return {
    id,
    route_id: route.id,
    line: { ...line, routes: undefined } as TripDetail['line'],
    direction: route.bound,
    origin: summary(0),
    destination: summary(-1),
    departure_time: stops[0].departure_time,
    departure_day_offset: 0,
    block_ref: null,
    stops
  };
}

/** Leaves at `start`, four minutes to every stop and one minute at it. */
const regular = (id: number, start: string) =>
  tripOf(id, {
    route_id: routeB.id,
    stops: routeB.stops.map((stop, index, { length }) => {
      const arrival = minutes(start) + index * 4;
      const departure = index && index < length - 1 ? arrival + 1 : arrival;
      return {
        stop_id: stop.id,
        arrival_time: clock(arrival),
        arrival_day_offset: 0,
        departure_time: clock(departure),
        departure_day_offset: 0
      };
    })
  });

/** A stand-in for the trip API that refuses what the forms cannot know in advance. */
async function mockTrips(page: Page) {
  const state = { trips: [regular(1, '07:00'), regular(2, '12:00')], sent: [] as string[] };
  await page.route('**/api/v1/lines/*/trips', (route) => {
    const id = Number(/lines\/(\d+)/.exec(route.request().url())![1]);
    const own = state.trips.filter((trip) => trip.line.id === id);
    return route.fulfill({ json: own.map((trip) => ({ ...trip, stops: undefined })) });
  });
  await page.route(/\/api\/v1\/trips(\/\d+)?$/, async (route) => {
    const request = route.request();
    const id = Number(new URL(request.url()).pathname.match(/\d+$/)?.[0]);
    const method = request.method();
    const trip = state.trips.find((item) => item.id === id);
    if (method !== 'GET') state.sent.push(`${method} ${id || ''}`.trim());
    if (id && !trip) return route.fulfill({ status: 404, json: { error: 'Not found' } });
    if (method === 'GET') return route.fulfill({ json: trip });
    if (method === 'DELETE') {
      state.trips = state.trips.filter((item) => item !== trip);
      return route.fulfill({ status: 204 });
    }
    const input = request.postDataJSON() as TripInput;
    const taken = state.trips.some(
      (item) =>
        item !== trip &&
        item.route_id === input.route_id &&
        item.departure_time === input.stops[0].departure_time
    );
    if (taken)
      return route.fulfill({
        status: 400,
        json: {
          error: 'Invalid request data',
          details: [
            {
              field: 'stops[1].departure_time',
              message: 'Is already the start of another trip of this route'
            }
          ]
        }
      });
    const saved = tripOf(id || 50 + state.trips.length, input);
    state.trips = [...state.trips.filter((item) => item !== trip), saved];
    return route.fulfill({ status: id ? 200 : 201, json: saved });
  });
  return state;
}

test.beforeEach(async ({ page }) => {
  await mockBrandAssets(page);
  await mockNetwork(page);
  await mockAuth(page);
});

const departure = (page: Page, stop: string) =>
  page.getByRole('textbox', { name: `Odjezd, ${stop}`, exact: true });
const arrival = (page: Page, stop: string) =>
  page.getByRole('textbox', { name: `Příjezd, ${stop}`, exact: true });
const first = routeB.stops[0].name;
const second = routeB.stops[1].name;
const last = routeB.stops.at(-1)!.name;
const saveTrip = (page: Page) => page.getByRole('button', { name: 'Uložit spoj' });
const dialog = (page: Page) => page.getByRole('dialog');
/** Arrivals at every stop but the first. */
const arrivals = (page: Page) =>
  page
    .getByRole('textbox', { name: /^Příjezd, / })
    .evaluateAll((fields) => fields.slice(1).map((field) => (field as HTMLInputElement).value));

test('a new trip takes its travel times from another one', async ({ page }) => {
  const api = await mockTrips(page);
  await logIn(page);
  await nav(page).getByRole('link', { name: 'Spoje' }).click();
  await page.getByRole('link', { name: 'Přidat spoj' }).click();
  await page.getByLabel('Trasa', { exact: true }).selectOption(String(routeB.id));
  await expect(departure(page, second)).toBeEnabled();
  await saveTrip(page).click();
  await expect(page.getByText('Vyplňte první odjezd.')).toBeVisible();
  await expect(page.locator('form [aria-invalid="true"]')).toHaveCount(1);
  await expect(departure(page, first)).toBeFocused();
  expect(api.sent).toEqual([]);

  await departure(page, first).fill('830');
  // Both times at the ends of the route are one, until somebody makes them differ.
  await expect(arrival(page, first)).toHaveValue('830');
  await expect(page.getByText('Vyplňte první odjezd.')).toHaveCount(0);
  await expect(arrival(page, second)).toHaveValue('08:34');
  await expect(departure(page, second)).toHaveValue('08:35');
  // Both times of a stop missing is one message.
  await arrival(page, second).fill('');
  await departure(page, second).fill('');
  await saveTrip(page).click();
  await expect(page.getByText('Vyplňte čas.')).toHaveCount(1);
  await expect(departure(page, second)).toHaveAccessibleDescription('Vyplňte čas.');
  await arrival(page, second).fill('8:34');
  await departure(page, second).fill('8.35');
  await expect(page.getByText('Vyplňte čas.')).toHaveCount(0);
  await departure(page, first).blur();
  await expect(departure(page, first)).toHaveValue('08:30');
  await saveTrip(page).click();
  await expect(notice(page, 'Spoj linky B s odjezdem 08:30 je uložený.')).toBeVisible();
  expect(api.sent).toEqual(['POST']);
  const saved = api.trips.at(-1)!;
  expect(saved.stops.map(({ stop }) => stop.id)).toEqual(routeB.stops.map((stop) => stop.id));
  expect(saved.stops[1]).toMatchObject({ arrival_time: '08:34', departure_time: '08:35' });
  expect(saved.stops.at(-1)!.departure_time).toBe(saved.stops.at(-1)!.arrival_time);
  await expect(page.getByRole('link', { name: '08:30' })).toBeVisible();
});

test('a trip over midnight needs no word about the day', async ({ page }) => {
  const api = await mockTrips(page);
  await logIn(page);
  await page.goto(`/admin/trips/new?trasa=${routeB.id}`);
  await expect(departure(page, second)).toBeEnabled();
  await departure(page, first).fill('23:54');
  // Midnight is marked where it falls, once.
  const stop = page.getByRole('rowheader', { name: routeB.stops[2].name });
  await expect(stop).toContainText('po půlnoci');
  await expect(page.getByRole('rowheader').filter({ hasText: 'po půlnoci' })).toHaveCount(1);
  // Arriving at 23:59 and leaving at 00:00.
  await departure(page, first).fill('23:55');
  await expect(page.getByRole('rowheader', { name: second })).toContainText(
    'odjezd po půlnoci, další den'
  );
  await departure(page, first).fill('23:54');
  await expect(page.getByText('příjezd na konečnou')).toContainText('00:18 další den.');
  await saveTrip(page).click();
  await expect(notice(page, 'Spoj linky B s odjezdem 23:54 je uložený.')).toBeVisible();
  const { stops } = api.trips.at(-1)!;
  expect(stops[0]).toMatchObject({ departure_time: '23:54', departure_day_offset: 0 });
  expect(stops[1]).toMatchObject({ arrival_time: '23:58', arrival_day_offset: 0 });
  expect(stops[2]).toMatchObject({ arrival_time: '00:02', arrival_day_offset: 1 });
  // Back in the list of the same route.
  await expect(page).toHaveURL(new RegExp(`trasa=${routeB.id}`));
});

test('times that go back are refused where they are', async ({ page }) => {
  const api = await mockTrips(page);
  await logIn(page);
  await page.goto('/admin/trips/1');
  await arrival(page, second).fill('06:50');
  await saveTrip(page).click();
  await expect(page.getByText('Příjezd je dřív než odjezd z předchozí zastávky.')).toBeVisible();
  await expect(arrival(page, second)).toBeFocused();
  await expect(page.locator('form [aria-invalid="true"]')).toHaveCount(1);
  await arrival(page, second).fill('07:06');
  await saveTrip(page).click();
  await expect(page.getByText('Odjezd je dřív než příjezd.')).toBeVisible();
  await expect(departure(page, second)).toBeFocused();
  expect(api.sent).toEqual([]);
  // Arriving and leaving in the same minute is fine.
  await departure(page, second).fill('07:06');
  await saveTrip(page).click();
  await expect(notice(page, 'Spoj linky B s odjezdem 07:00 je uložený.')).toBeVisible();
  expect(api.sent).toEqual(['PUT 1']);
});

test('the start of a trip moves the whole trip or just itself', async ({ page }) => {
  const api = await mockTrips(page);
  await logIn(page);
  await page.goto('/admin/trips/1');
  await expect(departure(page, first)).toHaveValue('07:00');
  await departure(page, first).fill('07:30');
  await expect(arrival(page, second)).toHaveValue('07:34');
  const moved = await arrivals(page);
  await page.getByLabel('S prvním odjezdem posunout i ostatní zastávky').uncheck();
  await departure(page, first).fill('07:29');
  expect(await arrivals(page)).toEqual(moved);

  // Another trip already leaves then; the message stands at the field until it changes.
  await departure(page, first).fill('12:00');
  await page.getByLabel('S prvním odjezdem posunout i ostatní zastávky').check();
  await departure(page, first).fill('12:00');
  await saveTrip(page).click();
  await expect(page.getByText('V tuhle dobu už po trase jiný spoj vyjíždí.')).toBeVisible();
  await expect(departure(page, first)).toBeFocused();
  await departure(page, first).fill('12:10');
  await expect(page.getByText('V tuhle dobu už po trase jiný spoj vyjíždí.')).toBeHidden();
  await saveTrip(page).click();
  await expect(notice(page, 'Spoj linky B s odjezdem 12:10 je uložený.')).toBeVisible();
  expect(api.sent).toEqual(['PUT 1', 'PUT 1']);
  // Leaving a minute earlier by hand made the first leg five minutes long, and it stays so.
  expect(api.trips.find((trip) => trip.id === 1)!.stops[1].arrival_time).toBe('12:15');

  // The passenger page in the same tab shows the new times, not the remembered ones.
  await page.getByRole('link', { name: 'Zobrazit pro cestující' }).click();
  await expect(page).toHaveURL(/\/trips\/1$/);
  await expect(page.getByText('12:10').first()).toBeVisible();
});

test('a trip is deleted only after a confirmation', async ({ page }) => {
  const api = await mockTrips(page);
  await logIn(page);
  await page.goto('/admin/trips/1');
  await page.getByRole('button', { name: 'Smazat spoj' }).click();
  await expect(dialog(page)).toContainText(`Linka B z ${first} do ${last}.`);
  await dialog(page).getByRole('button', { name: 'Zrušit' }).click();
  expect(api.sent).toEqual([]);
  await page.getByRole('button', { name: 'Smazat spoj' }).click();
  await dialog(page).getByRole('button', { name: 'Smazat' }).click();
  await expect(notice(page, 'Spoj linky B s odjezdem 07:00 je smazaný.')).toBeVisible();
  await expect(page.getByRole('link', { name: '07:00' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Smazat spoj linky B s odjezdem 12:00' }).click();
  await dialog(page).getByRole('button', { name: 'Smazat' }).click();
  await expect(notice(page, 'Spoj linky B s odjezdem 12:00 je smazaný.')).toBeVisible();
  await expect(page.getByText('Zatím tu není žádný spoj')).toBeVisible();
  expect(api.sent).toEqual(['DELETE 1', 'DELETE 2']);
  await page.goto('/admin/trips/1');
  await expect(page.getByRole('heading', { name: 'Tenhle spoj neexistuje' })).toBeVisible();
});

test('a line leads to the trips of its route', async ({ page }) => {
  await mockTrips(page);
  await logIn(page);
  await page.goto(`/admin/lines/${lineB.id}`);
  await page.getByRole('link', { name: '2 spoje' }).click();
  await expect(page.getByText(`Jen linka B směr ${last}`)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Zobrazit všechny' })).toBeVisible();
  await page.getByRole('link', { name: '07:00' }).click();
  await page.getByRole('link', { name: 'Zrušit' }).click();
  await expect(page).toHaveURL(new RegExp(`trasa=${routeB.id}$`));

  // A route nothing runs on yet: the usual minutes between stops, to be corrected.
  await page.goto(`/admin/lines/${lineB.id}`);
  await page.getByRole('link', { name: 'přidat spoj' }).click();
  await expect(page.getByText('Po téhle trase zatím nic nejezdí')).toBeVisible();
  await page
    .getByRole('textbox', { name: /^Odjezd, / })
    .first()
    .fill('10:00');
  await expect(page.getByRole('textbox', { name: /^Příjezd, / }).nth(1)).toHaveValue('10:03');
});

test('both times can be entered at every stop', async ({ page, isMobile }) => {
  const api = await mockTrips(page);
  await logIn(page);
  await page.goto(`/admin/trips/new?trasa=${routeB.id}`);
  await expect(departure(page, last)).toBeEnabled();
  // Coming from a route, only the time is left to say; a phone keeps its keyboard closed.
  if (isMobile) await expect(departure(page, first)).not.toBeFocused();
  else await expect(departure(page, first)).toBeFocused();
  await expect(page.getByRole('textbox', { name: /^Příjezd, / })).toHaveCount(routeB.stops.length);
  await expect(page.getByRole('textbox', { name: /^Odjezd, / })).toHaveCount(routeB.stops.length);
  // Whoever starts with the first field means the start of the trip.
  await arrival(page, first).fill('915');
  await page.keyboard.press('Tab');
  await expect(departure(page, first)).toBeFocused();
  await expect(departure(page, first)).toHaveValue('09:15');
  await expect(arrival(page, second)).toHaveValue('09:19');
  // The bus stands ten minutes at the start and five at the end.
  await arrival(page, first).fill('09:05');
  await expect(departure(page, first)).toHaveValue('09:15');
  const end = (await arrival(page, last).inputValue()).split(':');
  const leaves = `${end[0]}:${Number(end[1]) + 5}`;
  await departure(page, last).fill(leaves);
  await saveTrip(page).click();
  await expect(notice(page, 'Spoj linky B s odjezdem 09:15 je uložený.')).toBeVisible();
  const { stops } = api.trips.at(-1)!;
  expect(stops[0]).toMatchObject({ arrival_time: '09:05', departure_time: '09:15' });
  expect(stops.at(-1)).toMatchObject({ arrival_time: end.join(':'), departure_time: leaves });
});

test('the late trip still says next day after it is opened again', async ({ page }) => {
  const api = await mockTrips(page);
  await logIn(page);
  await page.goto(`/admin/trips/new?trasa=${routeB.id}`);
  await expect(departure(page, second)).toBeEnabled();
  await departure(page, first).fill('23:58');
  await expect(page.getByText('Ostatní časy se dopočítají')).toBeVisible();
  await page.getByLabel('S prvním odjezdem posunout i ostatní zastávky').uncheck();
  await expect(page.getByText('Ostatní časy se dopočítají')).toBeHidden();
  await arrival(page, second).fill('00:04');
  await departure(page, second).fill('00:04');
  await saveTrip(page).click();
  await page.getByRole('link', { name: '23:58' }).click();
  await expect(arrival(page, second)).toHaveValue('00:04');
  await expect(page.getByRole('rowheader', { name: second })).toContainText(
    'po půlnoci, další den'
  );
  expect(api.trips.at(-1)!.stops[1]).toMatchObject({
    arrival_time: '00:04',
    arrival_day_offset: 1
  });
});

test('a refusal of the API stands at its stop', async ({ page }) => {
  await mockTrips(page);
  await logIn(page);
  await page.goto('/admin/trips/1');
  await expect(departure(page, second)).toBeEnabled();
  await page.route('**/api/v1/trips/1', (route) =>
    route.request().method() === 'PUT'
      ? route.fulfill({
          status: 400,
          json: {
            error: 'Invalid request data',
            details: [
              {
                field: 'stops[2].arrival_time',
                message: 'Is before the departure from the previous stop'
              }
            ]
          }
        })
      : route.fallback()
  );
  await saveTrip(page).click();
  await expect(arrival(page, second)).toBeFocused();
  await expect(arrival(page, second)).toHaveAccessibleDescription(
    'Příjezd je dřív než odjezd z předchozí zastávky.'
  );
  await expect(page.locator('form [aria-invalid="true"]')).toHaveCount(1);
  await expect(page.getByText('Změny se neuložily.')).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/trips\/1$/);
});

test('another route brings its own stops, and the first one its own times', async ({ page }) => {
  const api = await mockTrips(page);
  // The edited trip is slower than the other one on its route.
  const slow = api.trips[0].stops.at(-1)!;
  slow.arrival_time = slow.departure_time = '07:59';
  await logIn(page);
  await page.goto('/admin/trips/1');
  await expect(arrival(page, last)).toHaveValue('07:59');
  const other = lines.find((line) => line.number === 'A')!.routes[0];
  const names = (route: typeof other) => route.stops.map((stop) => stop.name);
  await page.getByLabel('Trasa', { exact: true }).selectOption(String(other.id));
  await expect(page.getByRole('rowheader')).toHaveText(names(other));
  await expect(departure(page, other.stops[0].name)).toHaveValue('07:00');
  await expect(arrival(page, other.stops[1].name)).toHaveValue('07:03');
  await page.getByLabel('Trasa', { exact: true }).selectOption(String(routeB.id));
  await expect(page.getByRole('rowheader')).toHaveText(names(routeB));
  await expect(arrival(page, last)).toHaveValue('07:59');

  await page.getByLabel('Trasa', { exact: true }).selectOption(String(other.id));
  await expect(arrival(page, other.stops[1].name)).toHaveValue('07:03');
  await saveTrip(page).click();
  await expect(notice(page, 'Spoj linky A s odjezdem 07:00 je uložený.')).toBeVisible();
  const saved = api.trips.find((trip) => trip.id === 1)!;
  expect(saved.route_id).toBe(other.id);
  expect(saved.stops.map(({ stop }) => stop.name)).toEqual(names(other));
});
