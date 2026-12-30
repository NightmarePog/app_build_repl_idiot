import { expect, type Page } from '@playwright/test';

export const PASSWORD = 'Th1nk_D1ff3r3nt_Ac4d3my';

/** A stand-in for the login API that, like the real one, forgets a token at logout. */
export async function mockAuth(page: Page, { expiresIn = 28_800 } = {}) {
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

export const form = (page: Page) => page.getByRole('form', { name: 'Přihlášení' });
export const username = (page: Page) => form(page).getByLabel('Uživatelské jméno');
export const password = (page: Page) => form(page).getByRole('textbox', { name: 'Heslo' });
export const nav = (page: Page) => page.getByRole('navigation', { name: 'Administrace' });
export const logoutButton = (page: Page) => page.getByRole('button', { name: 'Odhlásit se' });

/** Logs out the way people do: the button, then yes. */
export async function logOut(page: Page) {
  await logoutButton(page).click();
  await page
    .getByRole('dialog', { name: 'Opravdu se chcete odhlásit?' })
    .getByRole('button', { name: 'Odhlásit se' })
    .click();
}

export async function logIn(page: Page) {
  await page.goto('/admin/login');
  await username(page).fill('admin');
  await password(page).fill(PASSWORD);
  await form(page).getByRole('button', { name: 'Přihlásit se' }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

/** What a list says about the last change. */
export const notice = (page: Page, text: string) =>
  page.getByRole('status').filter({ hasText: text });
