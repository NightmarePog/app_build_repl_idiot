import { expect, test } from '@playwright/test';

/** The proxy in front of the deployed app answers 502 for a page with headers over 4 KB. */
test('response headers stay far below what the hosting accepts', async ({ request }) => {
  const paths = [
    '/',
    '/stops',
    '/stops/1',
    '/lines',
    '/lines/1',
    '/trips/1',
    '/connections',
    '/contact',
    '/terms'
  ];
  const admin = ['', '/login', '/stops/new', '/lines/1', '/lines/1/routes/new', '/trips/1'];
  for (const path of [...paths, ...admin.map((section) => `/admin${section}`)]) {
    const response = await request.get(path);
    const size = response
      .headersArray()
      .reduce((sum, { name, value }) => sum + name.length + value.length + 4, 0);
    expect(size, path).toBeLessThan(2048);
    // The browser still learns early which scripts the page needs.
    expect(response.ok(), path).toBe(true);
    expect(await response.text(), path).toContain('rel="modulepreload"');
  }
});
