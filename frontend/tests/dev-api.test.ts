import { expect, test as base, type APIRequestContext } from '@playwright/test';
import { zLoginResponse, zStop, zTeamResponse } from '../src/lib/api/generated/zod.gen';

/** Mutations need a login token; reads ignore the header exactly like the backend. */
async function logIn(request: APIRequestContext) {
  const response = await request.post('/api/v1/auth/login', {
    data: { username: 'admin', password: 'Th1nk_D1ff3r3nt_Ac4d3my' }
  });
  const { token } = zLoginResponse.parse(await response.json());
  return { Authorization: `Bearer ${token}` };
}

/** `request` is logged in, for the tests that change data. */
const test = base.extend({
  request: async ({ playwright, baseURL }, use) => {
    const anonymous = await playwright.request.newContext({ baseURL });
    const request = await playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: await logIn(anonymous)
    });
    await use(request);
    await request.dispose();
    await anonymous.dispose();
  }
});

test('dev API rejects mutations without a login and keeps reads public', async ({ playwright }) => {
  const anonymous = await playwright.request.newContext({
    baseURL: test.info().project.use.baseURL,
    extraHTTPHeaders: {}
  });
  try {
    const input = {
      name: 'Test stop',
      wheelchair_accessible: true,
      has_shelter: false,
      has_ticket_machine: true
    };
    const stops = zStop.array().parse(await (await anonymous.get('/api/v1/stops')).json());
    expect((await anonymous.get(`/api/v1/stops/${stops[0].id}`)).status()).toBe(200);
    for (const headers of [
      {} as Record<string, string>,
      { Authorization: 'Bearer wrong' },
      { Authorization: 'Bearer Kyqc49jIM+5+D0Sed8ZQ671gxkd7W/bBTWjDtZ0Zrgk=' },
      { Authorization: (await logIn(anonymous)).Authorization.replace('Bearer', 'Basic') }
    ]) {
      for (const response of [
        await anonymous.post('/api/v1/stops', { data: input, headers }),
        await anonymous.put(`/api/v1/stops/${stops[0].id}`, { data: input, headers }),
        await anonymous.put(`/api/v1/stops/${stops[0].id}`, { data: {}, headers }),
        await anonymous.delete(`/api/v1/stops/${stops[0].id}`, { headers }),
        await anonymous.delete('/api/v1/stops/abc', { headers })
      ]) {
        expect(response.status()).toBe(401);
        expect(response.headers()['www-authenticate']).toBe('Bearer');
        expect(await response.json()).toEqual({ error: expect.any(String) });
      }
    }
    expect(zStop.array().parse(await (await anonymous.get('/api/v1/stops')).json())).toEqual(stops);
  } finally {
    await anonymous.dispose();
  }
});

test('Faker dev API serves the app and assets without backend dependencies', async ({ page }) => {
  const response = await page.request.get('/api/v1/stops');
  expect(response.status()).toBe(200);
  const stops = zStop.array().parse(await response.json());
  expect(stops.length).toBeGreaterThan(0);
  zTeamResponse.parse(await (await page.request.get('/api/v1/team')).json());
  for (const stop of stops) {
    const image = await page.request.get(stop.image_url!);
    expect(image.status()).toBe(200);
    expect(image.headers()['content-type']).toBe('image/png');
  }
  // List rows carry no photos; the selected stop's place card shows its image.
  await page.goto(`/stops?stop=${stops[0].id}`);
  await expect(
    page.getByRole('list', { name: 'Seznam zastávek' }).getByRole('listitem')
  ).toHaveCount(stops.length);
  const image = page.getByRole('img', { name: `Zastávka ${stops[0].name}`, exact: true });
  await expect
    .poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth))
    .toBeGreaterThan(0);
  const logo = page.locator('.brand-mark img:visible');
  await expect
    .poll(() => logo.evaluate((el: HTMLImageElement) => el.naturalWidth))
    .toBeGreaterThan(0);
  expect((await page.request.get('/api/v1/assets/fonts/dosis-variable.ttf')).status()).toBe(200);
  await page.getByRole('link', { name: `Detail zastávky ${stops[0].name}`, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(stops[0].name);
});

test('dev stop mutations persist in memory and validate inputs', async ({ request }) => {
  const input = {
    name: 'Test stop',
    wheelchair_accessible: true,
    has_shelter: false,
    has_ticket_machine: true
  };
  expect((await request.post('/api/v1/stops', { data: {} })).status()).toBe(422);
  const created = await request.post('/api/v1/stops', { data: input });
  expect(created.status()).toBe(201);
  const stop = zStop.parse(await created.json());
  const path = `/api/v1/stops/${stop.id}`;
  expect((await request.get(path)).status()).toBe(200);
  const updated = await request.put(path, { data: { ...input, name: 'Renamed' } });
  expect(zStop.parse(await updated.json()).name).toBe('Renamed');
  expect(zStop.parse(await (await request.get(path)).json()).name).toBe('Renamed');
  expect((await request.delete(path)).status()).toBe(204);
  expect((await request.get(path)).status()).toBe(404);
  expect((await request.get('/api/v1/stops-images/unknown.png')).status()).toBe(404);
});

test('dev API returns contract errors for invalid input and IDs', async ({ request }) => {
  const input = {
    name: 'Cejl',
    wheelchair_accessible: true,
    has_shelter: false,
    has_ticket_machine: true
  };
  const created = await request.post('/api/v1/stops', { data: input });
  const path = `/api/v1/stops/${(await created.json()).id}`;
  try {
    for (const data of [
      { ...input, extra: 1 },
      { ...input, image_url: '/image.png' },
      { ...input, has_shelter: 'true' },
      { name: 'Cejl' }
    ]) {
      for (const response of [
        await request.post('/api/v1/stops', { data }),
        await request.put(path, { data })
      ]) {
        expect(response.status()).toBe(422);
        expect(await response.json()).toEqual({
          error: 'Invalid request data',
          details: expect.arrayContaining([
            { field: expect.any(String), message: expect.any(String) }
          ])
        });
      }
    }
    for (const method of ['GET', 'PUT', 'DELETE']) {
      for (const id of ['0', '-1', '1.5', 'abc']) {
        const response = await request.fetch(`/api/v1/stops/${id}`, {
          method,
          data: method === 'PUT' ? input : undefined
        });
        expect(response.status()).toBe(400);
        expect(await response.json()).toEqual({ error: expect.any(String) });
      }
      const response = await request.fetch('/api/v1/stops/9999999', {
        method,
        data: method === 'PUT' ? input : undefined
      });
      expect(response.status()).toBe(404);
      expect(await response.json()).toEqual({ error: 'Stop not found' });
    }
  } finally {
    await request.delete(path);
  }
});

test('dev API logs the administrator in and out like the backend', async ({ playwright }) => {
  const api = await playwright.request.newContext({
    baseURL: test.info().project.use.baseURL,
    extraHTTPHeaders: {}
  });
  try {
    const login = (data: unknown) => api.post('/api/v1/auth/login', { data });
    expect((await login({ username: 'admin' })).status()).toBe(400);
    expect((await login({ username: 'admin', password: 'wrong' })).status()).toBe(401);
    const response = await login({ username: 'admin', password: 'Th1nk_D1ff3r3nt_Ac4d3my' });
    const { token } = zLoginResponse.parse(await response.json());
    const headers = { Authorization: `Bearer ${token}` };
    expect(await (await api.get('/api/v1/auth/me', { headers })).json()).toEqual({
      id: 1,
      username: 'admin'
    });
    expect((await api.post('/api/v1/auth/logout', { headers })).status()).toBe(204);
    expect((await api.get('/api/v1/auth/me', { headers })).status()).toBe(401);
  } finally {
    await api.dispose();
  }
});
