import { expect, test, type Page } from '@playwright/test';
import {
  PASSWORD,
  form,
  logIn,
  logOut,
  logoutButton,
  mockAuth,
  nav,
  notice,
  password,
  username
} from './fixtures/admin';
import { mockBrandAssets } from './fixtures/assets';
import { mockNetwork, seedLines } from './fixtures/network';
import type { Stop, StopInput } from '../src/lib/api/generated';
import { createStop } from './fixtures/stops';

const stops = [
  createStop(2, { name: 'Ada Exchange', has_shelter: true }),
  createStop(8, { name: 'Kernel Hub', has_shelter: false })
];
const summary = (id: number, name: string) => ({ id, name, image_url: null });
const trip = (id: number, departure_time: string, departure_day_offset = 0) => ({
  id,
  route_id: 20,
  line: seedLines[1],
  direction: 'outbound',
  origin: summary(6, 'Hopper Hall'),
  destination: summary(11, 'Campus Gate'),
  departure_time,
  departure_day_offset,
  block_ref: 'B01'
});

test.beforeEach(async ({ page }) => {
  await mockBrandAssets(page);
  await mockNetwork(page);
  await page.route('**/api/v1/stops', (route) => route.fulfill({ json: stops }));
  await page.route('**/api/v1/lines/*/trips', (route) =>
    route.fulfill({
      json: route.request().url().includes('/lines/2/')
        ? [trip(3, '00:09', 1), trip(1, '07:00'), trip(2, '12:00')]
        : []
    })
  );
});

test('a wrong password keeps the username and explains what happened', async ({ page }) => {
  await mockAuth(page);
  await page.goto('/admin/login');
  await username(page).fill('admin');
  await password(page).fill('wrong');
  await page.keyboard.press('Enter');

  await expect(page.getByRole('alert')).toHaveText('Nesprávné uživatelské jméno nebo heslo.');
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(username(page)).toHaveValue('admin');
  await expect(password(page)).toHaveValue('');
  await expect(password(page)).toBeFocused();

  // The second attempt works without retyping the name.
  await password(page).fill(PASSWORD);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/admin$/);
});

test('empty fields and an outage are not reported as wrong credentials', async ({ page }) => {
  const auth = await mockAuth(page);
  await page.goto('/admin/login');
  await form(page).getByRole('button', { name: 'Přihlásit se' }).click();
  await expect(page.getByRole('alert')).toHaveText('Vyplňte uživatelské jméno i heslo.');
  await expect(username(page)).toBeFocused();

  auth.down = true;
  await username(page).fill('admin');
  await password(page).fill(PASSWORD);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Server neodpovídá.');
  await expect(password(page)).toHaveValue(PASSWORD);
});

test('the login survives a refresh and every section offers logout', async ({ page }) => {
  const auth = await mockAuth(page);
  await logIn(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Administrace: Dopravní síť');
  const overview = page.getByRole('table', { name: 'Provoz linek' });
  await expect(overview.getByRole('row', { name: /Linka B/ })).toContainText(/3\s*07:00\s*00:09/);
  await expect(overview.getByRole('row', { name: /Linka A/ })).toContainText('Nejede');
  // Both mocked stops have a line; lines A and C have no trips.
  await expect(page.getByText('Linky bez spojů')).toBeVisible();
  await expect(page.getByText('Zastávky bez linky')).toHaveCount(0);
  await page.reload();
  await expect(logoutButton(page)).toBeVisible();

  for (const [label, path] of [
    ['Zastávky', 'stops'],
    ['Linky', 'lines'],
    ['Spoje', 'trips']
  ]) {
    await nav(page).getByRole('link', { name: label }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/${path}$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Administrace: ${label}`);
    await expect(page.getByRole('table', { name: label })).toBeVisible();
    await expect(nav(page).getByRole('link', { name: label })).toHaveAttribute(
      'aria-current',
      'page'
    );
    await expect(logoutButton(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
  }
  await page.reload();
  await expect(page.getByRole('table', { name: 'Spoje' })).toBeVisible();

  await logOut(page);
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect.poll(() => auth.tokens.size).toBe(0);
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(form(page)).toBeVisible();
});

test('passenger pages lead to the administration', async ({ page }) => {
  await mockAuth(page);
  const link = page.getByRole('banner').getByRole('link', { name: 'Administrace' });
  for (const path of ['/', '/contact']) {
    await page.goto(path);
    await expect(link).toBeInViewport({ ratio: 1 });
  }
  await link.click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  // Its own menu takes over from here.
  await expect(link).toHaveCount(0);

  // Whoever is logged in already is not asked again, also when coming from the search.
  await logIn(page);
  await page.goto('/contact');
  await link.click();
  await expect(nav(page)).toBeVisible();
  await page.goto('/contact');
  const search = page.getByRole('dialog', { name: 'Hledat v aplikaci' });
  // A click that comes before the page's script has started is lost, so try until it opens.
  await expect(async () => {
    await page
      .getByRole('banner')
      .getByRole('button', { name: /^Hledat/ })
      .click({ timeout: 1_000 });
    await expect(search).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await search.getByRole('combobox').fill('přihlášení');
  await search.getByRole('option', { name: /Administrace/ }).click();
  await expect(nav(page)).toBeVisible();
});

test('the overview says when nothing needs attention and maps the network', async ({ page }) => {
  await mockAuth(page);
  await page.route('**/api/v1/lines/*/trips', (route) => {
    const line = seedLines.find(({ id }) => route.request().url().includes(`/lines/${id}/`))!;
    return route.fulfill({ json: [{ ...trip(line.id, '07:00'), line }] });
  });
  await logIn(page);
  await expect(page.getByText('Všechno v pořádku')).toBeVisible();
  await expect(page.getByText('Linky bez spojů')).toHaveCount(0);

  // The map is the passengers' one; here a stop leads to its form.
  await page.getByRole('button', { name: 'Vybrat zastávku Kernel Hub' }).click();
  await expect(page).toHaveURL(/\/admin\/stops\/8$/);
});

test('logging out asks first and a no keeps the unfinished form', async ({ page }) => {
  const auth = await mockAuth(page);
  await logIn(page);
  await page.goto('/admin/stops/new');
  const name = page.getByLabel('Název');
  await name.fill('Rozepsaná');
  const question = page.getByRole('dialog', { name: 'Opravdu se chcete odhlásit?' });

  await logoutButton(page).click();
  // The safe answer is the one under Enter.
  await expect(question.getByRole('button', { name: 'Zrušit' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(question).toHaveCount(0);
  await logoutButton(page).click();
  await page.keyboard.press('Escape');
  await expect(question).toHaveCount(0);
  await expect(name).toHaveValue('Rozepsaná');
  expect(auth.tokens.size).toBe(1);

  await logOut(page);
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect.poll(() => auth.tokens.size).toBe(0);
});

test('every administration address needs a login', async ({ page }) => {
  await mockAuth(page);
  for (const path of ['/admin', '/admin/stops', '/admin/lines', '/admin/trips']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login$/);
  }
});

test('a login the server no longer accepts returns to the form', async ({ page }) => {
  const auth = await mockAuth(page);
  await logIn(page);
  await expect(nav(page)).toBeVisible();
  auth.tokens.clear();
  await page.reload();
  await expect(page).toHaveURL(/\/admin\/login\?vyprselo=1$/);
  await expect(page.getByRole('status').filter({ hasText: 'vypršelo' })).toBeVisible();
});

test('the administration closes by itself when the token expires', async ({ page }) => {
  await mockAuth(page, { expiresIn: 3 });
  await logIn(page);
  await expect(logoutButton(page)).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/login\?vyprselo=1$/, { timeout: 8_000 });
});

test('an outage does not log the administrator out', async ({ page }) => {
  const auth = await mockAuth(page);
  await logIn(page);
  await expect(logoutButton(page)).toBeVisible();
  auth.down = true;
  await page.reload();
  await expect(page.getByRole('button', { name: 'Načíst znovu' })).toBeVisible();
  auth.down = false;
  await page.getByRole('button', { name: 'Načíst znovu' }).click();
  await expect(nav(page)).toBeVisible();
});

test('logout works while the server is down', async ({ page }) => {
  const auth = await mockAuth(page);
  await logIn(page);
  await expect(nav(page)).toBeVisible();
  auth.down = true;
  await page.route('**/api/v1/auth/logout', (route) => route.abort());
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Administrace: Server neodpovídá'
  );
  await logOut(page);
  await expect(form(page)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('admin-session'))).toBeNull();
});

test('a tab with an ended login does not end a newer one from another tab', async ({
  page,
  context
}) => {
  const auth = await mockAuth(page);
  await logIn(page);
  // Leave the administration, so this tab no longer follows the others.
  await nav(page).getByRole('link', { name: 'Zastávky' }).click();
  await page.getByRole('table').getByRole('link', { name: 'Kernel Hub' }).click();
  await expect(page).toHaveURL(/\/stops\/8$/);

  // Meanwhile another tab logs out and in again.
  auth.tokens.clear();
  auth.tokens.add('newer');
  const other = await context.newPage();
  await mockBrandAssets(other);
  await other.goto('/contact');
  await other.evaluate(() =>
    localStorage.setItem(
      'admin-session',
      JSON.stringify({ token: 'newer', expiresAt: Date.now() + 3_600_000 })
    )
  );

  await page.goBack();
  await expect(page.getByRole('table', { name: 'Zastávky' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('admin-session'))).toContain('newer');
});

test('logging out in one tab closes the other', async ({ page, context }) => {
  await mockAuth(page);
  await logIn(page);
  await expect(logoutButton(page)).toBeVisible();
  const other = await context.newPage();
  await mockBrandAssets(other);
  await other.goto('/contact');
  await other.evaluate(() => localStorage.removeItem('admin-session'));
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test('a browser that cannot store the login still lets the administrator in', async ({ page }) => {
  await mockAuth(page);
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'admin-session') throw new DOMException('Full', 'QuotaExceededError');
      write.call(this, key, value);
    };
  });
  await logIn(page);
  await nav(page).getByRole('link', { name: 'Linky' }).click();
  await expect(page.getByRole('table', { name: 'Linky' })).toBeVisible();
});

test('logout during an outage ends the login that is stored now', async ({ page }) => {
  const auth = await mockAuth(page);
  await logIn(page);
  await expect(nav(page)).toBeVisible();
  auth.down = true;
  await page.reload();
  // A login from another tab replaces the one this error page was opened with.
  auth.tokens.add('newer');
  await page.evaluate(() =>
    localStorage.setItem(
      'admin-session',
      JSON.stringify({ token: 'newer', expiresAt: Date.now() + 3_600_000 })
    )
  );
  await logOut(page);
  await expect(form(page)).toBeVisible();
  await expect.poll(() => auth.tokens.has('newer')).toBe(false);
});

test('sections search their records and link to them', async ({ page }) => {
  await mockAuth(page);
  await logIn(page);
  await nav(page).getByRole('link', { name: 'Zastávky' }).click();
  const rows = page.getByRole('table').locator('tbody tr');
  await expect(rows).toHaveCount(2);
  await page.getByRole('textbox', { name: 'Hledat zastávku' }).fill('kernel b');
  await expect(rows).toHaveCount(1);
  await expect(rows.getByRole('link', { name: 'Kernel Hub' })).toHaveAttribute(
    'href',
    '/admin/stops/8'
  );
  await page.getByRole('textbox', { name: 'Hledat zastávku' }).fill('nic takového');
  await expect(page.getByRole('heading', { name: 'Hledání nic nenašlo' })).toBeVisible();
  await page.getByRole('button', { name: 'Vymazat hledání' }).click();
  await expect(rows).toHaveCount(2);

  // A trip after midnight belongs to the end of the operating day, not its start.
  await nav(page).getByRole('link', { name: 'Spoje' }).click();
  await expect(rows.getByRole('rowheader')).toHaveText(['07:00', '12:00', /00:09\s*po půlnoci/]);
});

test('a section that fails to load can be retried', async ({ page }) => {
  await mockAuth(page);
  await logIn(page);
  await page.route('**/api/v1/lines', (route) => route.fulfill({ status: 503, json: {} }));
  await nav(page).getByRole('link', { name: 'Linky' }).click();
  await expect(page.getByRole('alert')).toContainText('Linky se nepodařilo načíst');
  await page.route('**/api/v1/lines', (route) => route.fulfill({ json: seedLines }));
  await page.getByRole('button', { name: 'Zkusit znovu' }).click();
  await expect(page.getByRole('table', { name: 'Linky' })).toBeVisible();
});

test('tables fit the smallest phones without being cut off', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await mockAuth(page);
  await logIn(page);
  for (const label of ['Přehled', 'Zastávky', 'Linky', 'Spoje']) {
    await nav(page).getByRole('link', { name: label }).click();
    const table = page.getByRole('table', { name: label === 'Přehled' ? 'Provoz linek' : label });
    await expect(table).toBeVisible();
    expect(
      await table.evaluate(({ scrollWidth, parentElement }) => {
        return scrollWidth - parentElement!.clientWidth;
      }),
      label
    ).toBeLessThanOrEqual(0);
  }
});

/** A stand-in for the stop API that stores what is sent and refuses what the real one refuses. */
async function mockStopWrites(page: Page) {
  const state = { list: [...stops] as Stop[], sent: [] as string[], expired: false };
  const save = (id: number, input: StopInput) => createStop(id, { ...input } as Partial<Stop>);
  const taken = (name: string, id?: number) =>
    state.list.some((stop) => stop.name === name && stop.id !== id);
  const refused = {
    status: 422,
    json: {
      error: 'Invalid request data',
      details: [{ field: 'name', message: 'Is already used by another stop' }]
    }
  };
  await page.route(/\/api\/v1\/stops(\/\d+)?$/, async (route) => {
    const request = route.request();
    const id = Number(new URL(request.url()).pathname.match(/\d+$/)?.[0]);
    const method = request.method();
    if (method !== 'GET') {
      state.sent.push(`${method} ${id || ''}`.trim());
      if (state.expired) return route.fulfill({ status: 401, json: { error: 'Unauthorized' } });
    }
    if (method === 'POST') {
      const input = request.postDataJSON() as StopInput;
      if (taken(input.name)) return route.fulfill(refused);
      const stop = save(20, input);
      state.list = [...state.list, stop];
      return route.fulfill({ status: 201, json: stop });
    }
    if (!id) return route.fulfill({ json: state.list });
    const stop = state.list.find((item) => item.id === id);
    if (!stop) return route.fulfill({ status: 404, json: { error: 'Stop not found' } });
    if (method === 'PUT') {
      const input = request.postDataJSON() as StopInput;
      if (taken(input.name, id)) return route.fulfill(refused);
      state.list = state.list.map((item) => (item.id === id ? save(id, input) : item));
      return route.fulfill({ json: save(id, input) });
    }
    if (method === 'DELETE') {
      if (id === 8)
        return route.fulfill({
          status: 409,
          json: { error: 'Stop is used by lines B, C', lines: [seedLines[1], seedLines[2]] }
        });
      state.list = state.list.filter((item) => item.id !== id);
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: stop });
  });
  return state;
}

const stopName = (page: Page) => page.getByLabel('Název');
const saveStop = (page: Page) => page.getByRole('button', { name: 'Uložit zastávku' });

test('a new stop is checked, saved and shown to passengers', async ({ page }) => {
  await mockAuth(page);
  const api = await mockStopWrites(page);
  await logIn(page);
  await nav(page).getByRole('link', { name: 'Zastávky' }).click();
  await page.getByRole('link', { name: 'Přidat zastávku' }).click();
  await expect(page.getByRole('heading', { name: 'Nová zastávka' })).toBeVisible();
  // The section stays marked on its records' own pages.
  await expect(nav(page).getByRole('link', { name: 'Zastávky' })).toHaveAttribute(
    'aria-current',
    'true'
  );

  await page.getByLabel('Adresa fotografie').fill('fotka.jpg');
  await page.getByLabel('Vodorovně (x)').fill('sedm');
  await saveStop(page).click();
  await expect(page.getByText('Vyplňte název zastávky.')).toBeVisible();
  await expect(page.getByText(/^Zadejte celou webovou adresu/)).toBeVisible();
  await expect(page.getByText(/^Zadejte číslo/)).toBeVisible();
  await expect(stopName(page)).toBeFocused();
  await expect(stopName(page)).toHaveAttribute('aria-invalid', 'true');
  expect(api.sent).toEqual([]);

  // Corrected fields stop complaining at once.
  await stopName(page).fill('Kernel Hub');
  await expect(page.getByText('Vyplňte název zastávky.')).toBeHidden();
  await page.getByLabel('Adresa fotografie').fill('');
  await page.getByLabel('Vodorovně (x)').fill('39,5');
  await page.getByLabel('Svisle (y)').fill('24.25');
  await expect(page.getByRole('alert')).toHaveCount(0);

  // What only the server knows is shown at the field too.
  await saveStop(page).click();
  await expect(page.getByText('Zastávka s tímto názvem už existuje.')).toBeVisible();
  await expect(stopName(page)).toBeFocused();
  expect(api.list).toHaveLength(2);

  await stopName(page).fill('  Nový Dvůr ');
  await page.getByLabel('Lavička').check();
  await saveStop(page).click();
  await expect(notice(page, 'Zastávka Nový Dvůr je uložená.')).toBeVisible();
  await expect(page.getByRole('row', { name: /Nový Dvůr/ })).toBeVisible();
  expect(api.list.at(-1)).toMatchObject({
    name: 'Nový Dvůr',
    image_url: null,
    x: 39.5,
    y: 24.25,
    has_bench: true,
    has_display: false
  });
  await page.getByRole('link', { name: 'Zobrazit pro cestující' }).click();
  await expect(page.getByRole('heading', { name: 'Nový Dvůr', level: 1 })).toBeVisible();
  await expect(page.getByLabel('Lavička: ano')).toBeVisible();
});

test('the place of a stop is picked on the map', async ({ page }) => {
  await mockAuth(page);
  const api = await mockStopWrites(page);
  await logIn(page);
  await page.goto('/admin/stops/new');
  await stopName(page).fill('Nový Dvůr');
  const [x, y] = [page.getByLabel('Vodorovně (x)'), page.getByLabel('Svisle (y)')];
  const map = page.locator('.network-map');
  await map.scrollIntoViewIfNeeded();
  // Another stop's pin does not get in the way: the click goes to the map under it.
  await expect(async () => {
    const pin = (await map.locator('.stop-pin .plate').first().boundingBox())!;
    await page.mouse.click(pin.x + pin.width / 2, pin.y + pin.height / 2);
    await expect(map.locator('.stop-pin.placing')).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 15_000 });
  await expect(x).toHaveValue(/^\d+(,\d+)?$/);
  await expect(y).toHaveValue(/^\d+(,\d+)?$/);
  await saveStop(page).click();
  await expect(notice(page, 'Zastávka Nový Dvůr je uložená.')).toBeVisible();
  const saved = api.list.at(-1)!;
  expect([saved.x, saved.y].every((value) => value! > 0 && value! < 100)).toBe(true);

  await page.goto('/admin/stops/20');
  await expect(map.locator('.stop-pin.placing')).toBeVisible();
  await page.getByRole('button', { name: 'Odebrat z mapy' }).click();
  await expect(map.locator('.stop-pin.placing')).toHaveCount(0);
  await saveStop(page).click();
  await expect.poll(() => api.list.at(-1)!.x).toBeNull();
});

test('an edited stop changes for passengers who have the app open', async ({ page }) => {
  await mockAuth(page);
  const api = await mockStopWrites(page);
  await logIn(page);
  // The passenger pages load their own copy first.
  await page.goto('/stops');
  await expect(page.getByRole('list', { name: 'Seznam zastávek' })).toContainText('Ada Exchange');
  await page.goto('/admin/stops');
  await page.getByRole('link', { name: 'Ada Exchange' }).click();
  await expect(stopName(page)).toHaveValue('Ada Exchange');
  await expect(page.getByLabel('Střecha nad hlavou')).toBeChecked();
  await stopName(page).fill('Ada Lovelace');
  await page.getByLabel('Střecha nad hlavou').uncheck();
  await saveStop(page).click();
  await page.getByRole('link', { name: 'Zobrazit pro cestující' }).click();
  await expect(page.getByRole('heading', { name: 'Ada Lovelace', level: 1 })).toBeVisible();
  await expect(page.getByLabel('Střecha nad hlavou: ne')).toBeVisible();
  await page.getByRole('link', { name: 'Všechny zastávky' }).first().click();
  const list = page.getByRole('list', { name: 'Seznam zastávek' });
  await expect(list).toContainText('Ada Lovelace');
  await expect(list).not.toContainText('Ada Exchange');
  expect(api.sent).toEqual(['PUT 2']);
});

test('deleting a stop asks first and explains which lines need it', async ({ page }) => {
  await mockAuth(page);
  const api = await mockStopWrites(page);
  await logIn(page);
  await nav(page).getByRole('link', { name: 'Zastávky' }).click();
  const rows = page.getByRole('table').locator('tbody tr');
  const dialog = page.getByRole('dialog');

  await page.getByRole('button', { name: 'Smazat zastávku Kernel Hub' }).click();
  await expect(dialog).toContainText('Smazat zastávku Kernel Hub?');
  // Enter must not delete by accident.
  await expect(dialog.getByRole('button', { name: 'Zrušit' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(api.sent).toEqual([]);

  await page.getByRole('button', { name: 'Smazat zastávku Kernel Hub' }).click();
  await dialog.getByRole('button', { name: 'Smazat' }).click();
  await expect(dialog).toContainText('Zastávku nejde smazat');
  await expect(dialog.getByRole('listitem')).toHaveCount(2);
  await expect(dialog.getByRole('link', { name: /Linka B/ })).toBeVisible();
  await dialog.getByRole('button', { name: 'Rozumím' }).click();
  await expect(rows).toHaveCount(2);

  await page.getByRole('link', { name: 'Ada Exchange' }).click();
  await page.getByRole('button', { name: 'Smazat zastávku', exact: true }).click();
  await dialog.getByRole('button', { name: 'Smazat' }).click();
  await expect(notice(page, 'Zastávka Ada Exchange je smazaná.')).toBeVisible();
  await expect(rows).toHaveCount(1);
  expect(api.sent).toEqual(['DELETE 8', 'DELETE 2']);
});

test('a login that ends while a stop is edited keeps what was typed', async ({ page }) => {
  await mockAuth(page);
  const api = await mockStopWrites(page);
  await logIn(page);
  await page.goto('/admin/stops/2');
  await stopName(page).fill('Rozepsaný název');
  api.expired = true;
  await saveStop(page).click();
  await expect(page.getByRole('alert')).toContainText('Přihlášení vypršelo');
  await expect(stopName(page)).toHaveValue('Rozepsaný název');
});

test('a stop that does not exist has no form', async ({ page }) => {
  await mockAuth(page);
  await mockStopWrites(page);
  await logIn(page);
  await page.goto('/admin/stops/999');
  await expect(page.getByRole('heading', { name: 'Tahle zastávka neexistuje' })).toBeVisible();
});

test('the stop form fits the smallest phones', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await mockAuth(page);
  await mockStopWrites(page);
  await logIn(page);
  await page.goto('/admin/stops/2');
  await expect(saveStop(page)).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  ).toBeLessThanOrEqual(0);
});

/** Counts requests for the records the administration shows. */
function countData(page: Page) {
  const seen: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (/^\/api\/v1\/(stops|lines|routes|trips)(\/|$)/.test(pathname)) seen.push(pathname);
  });
  return seen;
}

test('a slow login check shows only a status and requests no records', async ({ page }) => {
  const auth = await mockAuth(page);
  await logIn(page);
  await expect(nav(page)).toBeVisible();
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route('**/api/v1/auth/me', async (route) => {
    await held;
    await route.fallback();
  });
  // The overview may still be loading; only requests of the next page count.
  await page.goto('about:blank');
  const data = countData(page);
  await page.goto('/admin/stops');
  await expect(page.getByRole('status')).toHaveText('Ověřuji přihlášení');
  await expect(nav(page)).toHaveCount(0);
  await expect(page.getByRole('table')).toHaveCount(0);
  expect(data).toEqual([]);
  answer();
  await expect(page.getByRole('table', { name: 'Zastávky' })).toBeVisible();
  expect(auth.tokens.size).toBe(1);
});

test('a visitor who opens a section directly gets the login and no records', async ({ page }) => {
  await mockAuth(page);
  const data = countData(page);
  for (const path of ['/admin', '/admin/stops', '/admin/lines', '/admin/trips']) {
    await page.goto(path);
    await expect(form(page)).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/login$/);
  }
  expect(data).toEqual([]);
});
