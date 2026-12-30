import { expect, test, type Page } from '@playwright/test';
import { mockBrandAssets } from './fixtures/assets';
import { mockNetwork, seedLines } from './fixtures/network';
import { createStop } from './fixtures/stops';

const PASSWORD = 'Th1nk_D1ff3r3nt_Ac4d3my';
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

/** A stand-in for the login API that, like the real one, forgets a token at logout. */
async function mockAuth(page: Page, { expiresIn = 28_800 } = {}) {
  const state = { tokens: new Set<string>(), logins: 0, down: false };
  const bearer = (header?: string) => header?.replace(/^Bearer /, '') ?? '';
  await page.route('**/api/v1/auth/login', async (route) => {
    if (state.down) return route.abort();
    const { username, password } = route.request().postDataJSON();
    if (username !== 'admin' || password !== PASSWORD)
      return route.fulfill({ status: 401, json: { error: 'Invalid username or password' } });
    const token = `token-${++state.logins}`;
    state.tokens.add(token);
    return route.fulfill({ json: { token, token_type: 'Bearer', expires_in: expiresIn } });
  });
  await page.route('**/api/v1/auth/me', (route) => {
    if (state.down) return route.fulfill({ status: 503, json: { error: 'Unavailable' } });
    return state.tokens.has(bearer(route.request().headers().authorization))
      ? route.fulfill({ json: { id: 1, username: 'admin' } })
      : route.fulfill({ status: 401, json: { error: 'Unauthorized' } });
  });
  await page.route('**/api/v1/auth/logout', (route) => {
    state.tokens.delete(bearer(route.request().headers().authorization));
    return route.fulfill({ status: 204 });
  });
  return state;
}

const form = (page: Page) => page.getByRole('form', { name: 'Přihlášení' });
const username = (page: Page) => form(page).getByLabel('Uživatelské jméno');
const password = (page: Page) => form(page).getByRole('textbox', { name: 'Heslo' });
const nav = (page: Page) => page.getByRole('navigation', { name: 'Administrace' });
const logoutButton = (page: Page) => page.getByRole('button', { name: 'Odhlásit se' });

async function logIn(page: Page) {
  await page.goto('/admin/login');
  await username(page).fill('admin');
  await password(page).fill(PASSWORD);
  await form(page).getByRole('button', { name: 'Přihlásit se' }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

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

  await logoutButton(page).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect.poll(() => auth.tokens.size).toBe(0);
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(form(page)).toBeVisible();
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
  await logoutButton(page).click();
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
  await logoutButton(page).click();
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
  await expect(rows.getByRole('link', { name: 'Kernel Hub' })).toHaveAttribute('href', '/stops/8');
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
