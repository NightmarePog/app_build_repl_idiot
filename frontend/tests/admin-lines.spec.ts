import { expect, test, type Page } from '@playwright/test';
import type { LineDetail, LineInput, RouteInput } from '../src/lib/api/generated';
import { logIn, mockAuth, nav, notice } from './fixtures/admin';
import { mockBrandAssets } from './fixtures/assets';
import { mockNetwork, seedDetails } from './fixtures/network';
import { createStop } from './fixtures/stops';

const seed = Object.values(seedDetails) as LineDetail[];
const stops = [
  ...new Map(seed.flatMap((line) => line.routes[0].stops).map((stop) => [stop.id, stop])).values()
].map(({ id, name }) => createStop(id, { name }));
const stopId = (name: string) => stops.find((stop) => stop.name === name)!.id;

/** A stand-in for the line and route API that refuses what the real one refuses. */
async function mockLineWrites(page: Page) {
  const state = {
    lines: structuredClone(seed),
    /** Routes with trips. */
    busy: new Set([20, 21]),
    sent: [] as string[]
  };
  const lineOf = (id: number) => state.lines.find((line) => line.id === id);
  const invalid = (field: string, message: string) => ({
    status: 400,
    json: { error: 'Invalid request data', details: [{ field, message }] }
  });
  const missing = { status: 404, json: { error: 'Not found' } };
  const routeOf = (id: number, input: RouteInput) => ({
    id,
    bound: input.direction,
    direction: stops.find((stop) => stop.id === input.stop_ids.at(-1))!.name,
    stops: input.stop_ids.map((stop, index) => ({
      id: stop,
      name: stops.find((item) => item.id === stop)!.name,
      position: index + 1
    }))
  });
  const managed = (line: number, route: ReturnType<typeof routeOf>) => ({
    id: route.id,
    line_id: line,
    direction: route.bound,
    stops: route.stops.map((stop, index) => ({
      stop_order: index + 1,
      stop: { id: stop.id, name: stop.name, image_url: null }
    }))
  });

  await page.route(/\/api\/v1\/lines(\/\d+)?$/, async (route) => {
    const request = route.request();
    const id = Number(new URL(request.url()).pathname.match(/\d+$/)?.[0]);
    const method = request.method();
    if (method !== 'GET') state.sent.push(`${method} ${id || ''}`.trim());
    if (method === 'POST' || method === 'PUT') {
      const input = request.postDataJSON() as LineInput;
      const taken = state.lines.some(
        (line) => line.id !== id && line.number.toLowerCase() === input.number.toLowerCase()
      );
      if (taken) return route.fulfill(invalid('number', 'Is already used by another line'));
      const line = { ...input, id: id || 30, routes: lineOf(id)?.routes ?? [] } as LineDetail;
      state.lines = id
        ? state.lines.map((item) => (item.id === id ? line : item))
        : [...state.lines, line];
      return route.fulfill({ status: id ? 200 : 201, json: { ...line, routes: undefined } });
    }
    if (!id)
      return route.fulfill({ json: state.lines.map((line) => ({ ...line, routes: undefined })) });
    const line = lineOf(id);
    if (!line) return route.fulfill(missing);
    if (method !== 'DELETE') return route.fulfill({ json: line });
    if (line.routes.length)
      return route.fulfill({ status: 409, json: { error: 'Line has routes, delete them first' } });
    state.lines = state.lines.filter((item) => item.id !== id);
    return route.fulfill({ status: 204 });
  });

  await page.route(/\/api\/v1\/routes(\/\d+)?$/, async (route) => {
    const request = route.request();
    const id = Number(new URL(request.url()).pathname.match(/\d+$/)?.[0]);
    const method = request.method();
    state.sent.push(`${method} route ${id || ''}`.trim());
    const owner = state.lines.find((line) => line.routes.some((item) => item.id === id));
    if (id && !owner) return route.fulfill(missing);
    if (method === 'DELETE') {
      if (state.busy.has(id))
        return route.fulfill({
          status: 409,
          json: { error: 'Route has trips, delete them first' }
        });
      owner!.routes = owner!.routes.filter((item) => item.id !== id);
      return route.fulfill({ status: 204 });
    }
    const input = request.postDataJSON() as RouteInput;
    const line = lineOf(input.line_id)!;
    const before = line.routes.find((item) => item.id === id);
    if (state.busy.has(id) && before!.stops.map((stop) => stop.id).join() !== input.stop_ids.join())
      return route.fulfill({
        status: 409,
        json: { error: 'Route has trips, its stops cannot change' }
      });
    const saved = routeOf(id || 90 + line.routes.length, input);
    line.routes = [...line.routes.filter((item) => item !== before), saved];
    return route.fulfill({ status: id ? 200 : 201, json: managed(line.id, saved) });
  });
  return state;
}

test.beforeEach(async ({ page }) => {
  await mockBrandAssets(page);
  await mockNetwork(page);
  await mockAuth(page);
  await page.route('**/api/v1/stops', (route) => route.fulfill({ json: stops }));
  await page.route('**/api/v1/lines/*/trips', (route) => {
    const line = seed[1];
    const [first, last] = [line.routes[0].stops[0], line.routes[0].stops.at(-1)!];
    const summary = ({ id, name }: { id: number; name: string }) => ({ id, name, image_url: null });
    return route.fulfill({
      json: route.request().url().includes('/lines/2/')
        ? ['07:00', '12:00'].map((departure_time, index) => ({
            id: 1 + index,
            route_id: 20,
            line: { id: 2, number: 'B', name: line.name, type: 'bus', color: line.color },
            direction: 'outbound',
            origin: summary(first),
            destination: summary(last),
            departure_time,
            departure_day_offset: 0,
            block_ref: null
          }))
        : []
    });
  });
});

const number = (page: Page) => page.getByLabel('Číslo');
const color = (page: Page) => page.getByRole('textbox', { name: 'Barva' });
const saveLine = (page: Page) => page.getByRole('button', { name: 'Uložit linku' });
const saveRoute = (page: Page) => page.getByRole('button', { name: 'Uložit trasu' });
const picker = (page: Page) => page.getByRole('combobox', { name: 'Přidat zastávku' });
const order = (page: Page) => page.getByRole('listitem').locator('.name');
const dialog = (page: Page) => page.getByRole('dialog');

async function addStops(page: Page, ...names: string[]) {
  for (const name of names) {
    await picker(page).fill(name);
    await page.getByRole('option', { name }).click();
    await expect(order(page).last()).toHaveText(name);
  }
}

test('a new line is checked, saved and changed', async ({ page }) => {
  const api = await mockLineWrites(page);
  await logIn(page);
  await nav(page).getByRole('link', { name: 'Linky' }).click();
  await page.getByRole('link', { name: 'Přidat linku' }).click();
  await color(page).fill('modrá');
  await saveLine(page).click();
  await expect(page.getByText('Vyplňte číslo linky.')).toBeVisible();
  await expect(page.getByText('Vyplňte název linky.')).toBeVisible();
  await expect(page.getByText('Zadejte barvu, například #4F46E5.')).toBeVisible();
  await expect(number(page)).toBeFocused();
  expect(api.sent).toEqual([]);

  await number(page).fill('b');
  await page.getByLabel('Název').fill('Noční rozvoz');
  await color(page).fill('9333ea');
  await saveLine(page).click();
  await expect(page.getByText('Linka s tímto číslem už existuje.')).toBeVisible();
  await expect(number(page)).toBeFocused();

  await number(page).fill(' N1 ');
  await page.getByLabel('Typ').selectOption({ label: 'Noční linka' });
  await saveLine(page).click();
  await expect(notice(page, 'Linka N1 je uložená. Přidejte jí trasu.')).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/lines\/30$/);
  expect(api.lines.at(-1)).toEqual({
    id: 30,
    number: 'N1',
    name: 'Noční rozvoz',
    type: 'night',
    color: '#9333EA',
    routes: []
  });

  await number(page).fill('N2');
  await color(page).fill('#C2185B');
  await saveLine(page).click();
  await expect(notice(page, 'Linka N2 je uložená.')).toBeVisible();
  await expect(page.getByRole('row', { name: /Linka N2/ })).toBeVisible();
  expect(api.lines.at(-1)).toMatchObject({ number: 'N2', color: '#C2185B', type: 'night' });
});

test('a route keeps the chosen direction and order of stops', async ({ page }) => {
  const api = await mockLineWrites(page);
  api.lines.push({ ...api.lines[0], id: 30, number: 'D', name: 'Nová', routes: [] });
  await logIn(page);
  await page.goto('/admin/lines/30');
  await page.getByRole('link', { name: 'Přidat trasu tam' }).click();
  await expect(page.getByRole('radio', { name: /Tam/ })).toBeChecked();
  await saveRoute(page).click();
  await expect(page.getByText('Trasa musí mít aspoň dvě zastávky.')).toBeVisible();
  await expect(picker(page)).toBeFocused();
  expect(api.sent).toEqual([]);

  await addStops(page, 'Kernel Hub', 'Byte Square', 'Campus Gate');
  await expect(page.getByText('Trasa musí mít aspoň dvě zastávky.')).toBeHidden();
  // A stop can be on the route only once, so it is no longer offered.
  await picker(page).fill('Kernel');
  await expect(page.getByRole('option')).toHaveText('Kernel Hub už na trase je');
  // Text that is no stop is not dropped in silence.
  await saveRoute(page).click();
  await expect(page.getByText('Vyberte zastávku ze seznamu')).toBeVisible();
  expect(api.sent).toEqual([]);
  // A typed stop counts even when the form is sent without picking it from the list.
  await page.getByRole('button', { name: 'Odebrat Campus Gate z trasy' }).click();
  await picker(page).fill('campus');
  await picker(page).press('Escape');
  await saveRoute(page).click();
  await expect(notice(page, 'Trasa směr Campus Gate je uložená.')).toBeVisible();

  await page.getByRole('link', { name: 'Upravit trasu směr Campus Gate' }).click();
  await page.getByRole('radio', { name: /Zpět/ }).check();
  // The last stop goes first, one place at a time, without losing the button from the keyboard.
  const forward = page.getByRole('button', { name: 'Posunout Campus Gate dopředu' });
  await forward.focus();
  await page.keyboard.press('Enter');
  await expect(forward).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(forward).toHaveAttribute('aria-disabled', 'true');
  await expect(order(page)).toHaveText(['Campus Gate', 'Kernel Hub', 'Byte Square']);
  await page.getByRole('button', { name: 'Odebrat Kernel Hub z trasy' }).click();
  await expect(page.getByRole('button', { name: 'Odebrat Byte Square z trasy' })).toBeFocused();
  await addStops(page, 'Ada Exchange');
  await saveRoute(page).click();
  await expect(notice(page, 'Trasa směr Ada Exchange je uložená.')).toBeVisible();
  expect(api.lines.at(-1)!.routes).toHaveLength(1);

  await page.getByRole('link', { name: 'Upravit trasu směr Ada Exchange' }).click();
  await expect(order(page)).toHaveText(['Campus Gate', 'Byte Square', 'Ada Exchange']);
  await expect(page.getByRole('radio', { name: /Zpět/ })).toBeChecked();

  // The way there can start from the way back.
  await page.goto('/admin/lines/30/routes/new');
  await expect(page.getByRole('radio', { name: /Tam/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: /Zpět/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Převzít opačný směr' }).click();
  await expect(order(page)).toHaveText(['Ada Exchange', 'Byte Square', 'Campus Gate']);
  await saveRoute(page).click();
  await expect(notice(page, 'Trasa směr Campus Gate je uložená.')).toBeVisible();
  await page.goto('/admin/lines/30/routes/new');
  await expect(page.getByText('Linka už má trasu v obou směrech')).toBeVisible();
});

test('stops are reordered by dragging', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Dragging is tested with a mouse.');
  await mockLineWrites(page);
  await logIn(page);
  await page.goto('/admin/lines/3/routes/30');
  await expect(order(page)).toHaveCount(6);
  const grips = page.locator('ol .grip');
  const [from, to] = [await grips.nth(4).boundingBox(), await grips.nth(1).boundingBox()];
  await page.mouse.move(from!.x + 8, from!.y + 20);
  await page.mouse.down();
  await page.mouse.move(to!.x + 8, to!.y + 10, { steps: 15 });
  await page.mouse.up();
  await expect(order(page)).toHaveText([
    'Edison East',
    'Byte Square',
    'Notebook Quay',
    'Kernel Hub',
    'Library Loop',
    'Quantum Commons'
  ]);
  // Once released, the pointer moves nothing.
  await page.mouse.move(from!.x + 8, from!.y + 20);
  await expect(order(page).nth(1)).toHaveText('Byte Square');
});

test('a route with trips says in advance that its stops cannot change', async ({ page }) => {
  const api = await mockLineWrites(page);
  await logIn(page);
  await page.goto('/admin/lines/2');
  await expect(page.getByText('Zastávky půjde měnit, až na trase nebudou')).toHaveCount(1);
  await page.getByRole('link', { name: 'Zobrazit trasu směr Campus Gate' }).click();
  await expect(page.getByText('Zastávky a jejich pořadí zatím nejde změnit.')).toBeVisible();
  await expect(page.getByText(/Po trase jezdí 2 spoje/)).toBeVisible();
  await expect(picker(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^(Posunout|Odebrat)/ })).toHaveCount(0);

  await expect(saveRoute(page)).toHaveCount(0);

  // The trips were added after the page was opened: the change is refused and explained.
  await page.goto('/admin/lines/2/routes/21');
  await page.getByRole('button', { name: 'Odebrat Kernel Hub z trasy' }).click();
  await saveRoute(page).click();
  await expect(page.getByRole('alert')).toContainText('Po trase mezitím začaly jezdit spoje');
  expect(api.lines[1].routes.find((route) => route.id === 21)!.stops).toHaveLength(7);
});

test('deleting a line or a route asks first and says what to delete before it', async ({
  page
}) => {
  const api = await mockLineWrites(page);
  await logIn(page);
  await nav(page).getByRole('link', { name: 'Linky' }).click();
  await page.getByRole('button', { name: 'Smazat linku B' }).click();
  await dialog(page).getByRole('button', { name: 'Zrušit' }).click();
  await expect(dialog(page)).toBeHidden();
  expect(api.sent).toEqual([]);

  await page.getByRole('button', { name: 'Smazat linku B' }).click();
  await dialog(page).getByRole('button', { name: 'Smazat' }).click();
  await expect(dialog(page)).toContainText('Linku nejde smazat');
  await expect(dialog(page)).toContainText('Nejdřív smažte jejich spoje a potom obě trasy.');
  await dialog(page)
    .getByRole('link', { name: /Campus Gate/ })
    .click();
  await page.getByRole('button', { name: 'Smazat trasu' }).click();
  await dialog(page).getByRole('button', { name: 'Smazat' }).click();
  await expect(dialog(page)).toContainText('Trasu nejde smazat');
  await expect(dialog(page)).toContainText('jezdí 2 spoje');
  await dialog(page).getByRole('button', { name: 'Rozumím' }).click();
  expect(api.lines[1].routes).toHaveLength(2);

  // Without trips the routes go first, then the line.
  await page.goto('/admin/lines/1');
  for (const direction of ['Stack Garden', 'Turing Terminal']) {
    await page.getByRole('button', { name: `Smazat trasu směr ${direction}` }).click();
    await dialog(page).getByRole('button', { name: 'Smazat' }).click();
    await expect(notice(page, `Trasa směr ${direction} je smazaná.`)).toBeVisible();
  }
  await page.getByRole('button', { name: 'Smazat linku' }).click();
  await dialog(page).getByRole('button', { name: 'Smazat' }).click();
  await expect(notice(page, 'Linka A je smazaná.')).toBeVisible();
  await expect(page.getByRole('row', { name: /Linka A/ })).toHaveCount(0);
});

test('lines and routes that do not exist have no form', async ({ page }) => {
  await mockLineWrites(page);
  await logIn(page);
  await page.goto('/admin/lines/99');
  await expect(page.getByText('Tahle linka neexistuje')).toBeVisible();
  // A route of another line is not a route of this one.
  await page.goto('/admin/lines/1/routes/20');
  await expect(page.getByText('Tahle trasa neexistuje')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Uložit trasu' })).toHaveCount(0);
});

test('line and route forms fit the smallest phones', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await mockLineWrites(page);
  await logIn(page);
  for (const path of ['lines', 'lines/new', 'lines/2', 'lines/2/routes/20', 'lines/3/routes/30']) {
    await page.goto(`/admin/${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('status', { name: /Načítám/ })).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      path
    ).toBeLessThanOrEqual(0);
  }
});

test('passengers see a stop that only the way back calls at', async ({ page }) => {
  const api = await mockLineWrites(page);
  // Line A returns through Library Loop.
  const back = api.lines[0].routes[1];
  back.stops.splice(1, 0, { id: stopId('Library Loop'), name: 'Library Loop', position: 2 });
  await page.route(`**/api/v1/stops/${stopId('Library Loop')}`, (route) =>
    route.fulfill({ json: createStop(stopId('Library Loop'), { name: 'Library Loop' }) })
  );
  await page.route('**/api/v1/stops/*/departures', (route) => route.fulfill({ json: [] }));
  await page.goto(`/stops/${stopId('Library Loop')}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Library Loop' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Linka A/ }).first()).toBeVisible();
});

test('a line without routes or trips has a page for passengers', async ({ page }) => {
  const api = await mockLineWrites(page);
  api.lines.push({ ...api.lines[0], id: 30, number: 'D', name: 'Nová', routes: [] });
  await page.goto('/lines/30');
  await expect(page.getByRole('heading', { level: 1, name: /Nová/ })).toBeVisible();
  await expect(page.getByText('Trasa linky zatím není zadaná')).toBeVisible();
  // Line A has routes but no trips, so there are no travel times to show.
  await page.goto('/lines/1');
  await expect(page.getByRole('list', { name: /Zastávky směr/ })).toBeVisible();
  await expect(page.getByText('Jízdní doba')).toHaveCount(0);
  await expect(page.getByText('0 min')).toHaveCount(0);
});
