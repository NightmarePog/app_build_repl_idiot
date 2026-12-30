import { browser } from '$app/environment';
import { getMe, login, logout, type User } from '$lib/api/generated';
import { client } from '$lib/api/generated/client.gen';

/**
 * The administrator's login in this browser. The token is kept in localStorage so it survives a
 * refresh and is shared between tabs; the server decides whether it is still valid.
 */
const KEY = 'admin-session';
export type Session = { token: string; expiresAt: number };

function parse(text: string | null): Session | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as Partial<Session> | null;
    return typeof value?.token === 'string' && typeof value.expiresAt === 'number'
      ? { token: value.token, expiresAt: value.expiresAt }
      : null;
  } catch {
    return null;
  }
}

/** Set when a write failed (storage full or blocked): this tab then keeps the login in memory. */
let memoryOnly = false;

/** The login shared by all tabs, or undefined when this browser offers no storage. */
function stored(): Session | null | undefined {
  if (!browser || memoryOnly) return undefined;
  try {
    return parse(localStorage.getItem(KEY));
  } catch {
    return undefined;
  }
}

let session = $state.raw<Session | null>(stored() ?? null);

function remember(next: Session | null) {
  session = next;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
    memoryOnly = false;
  } catch {
    // Without storage the login lasts until the page is closed.
    memoryOnly = true;
  }
}

/** Picks up a login or logout made in another tab since this one last looked. */
export function refreshSession() {
  const latest = stored();
  if (latest !== undefined) session = latest;
  return session;
}

/** Drops a login that is no longer valid, but never a newer one made in another tab. */
function forget(ended: Session) {
  if (refreshSession()?.token === ended.token) remember(null);
}

// Every API call the contract marks as secured sends the token; public reads stay anonymous.
client.setConfig({ auth: () => session?.token });

export function currentSession() {
  return session;
}

export function isExpired(value: Session) {
  return value.expiresAt <= Date.now();
}

export async function signIn(
  username: string,
  password: string
): Promise<'ok' | 'invalid' | 'unavailable'> {
  const { data, response } = await login({
    body: { username, password },
    signal: AbortSignal.timeout(10_000)
  });
  if (data) {
    remember({ token: data.token, expiresAt: Date.now() + data.expires_in * 1000 });
    return 'ok';
  }
  return response?.status === 401 || response?.status === 400 ? 'invalid' : 'unavailable';
}

/**
 * Asks the server who is logged in. 'expired' also clears the stored login; a server that cannot
 * answer keeps it, so an outage does not log anyone out.
 */
export async function verifySession(
  fetcher: typeof globalThis.fetch
): Promise<User | 'none' | 'expired' | 'unavailable'> {
  const checked = refreshSession();
  if (!checked) return 'none';
  if (isExpired(checked)) {
    forget(checked);
    return 'expired';
  }
  const { data, response } = await getMe({
    auth: checked.token,
    fetch: fetcher,
    signal: AbortSignal.timeout(10_000)
  }).catch(() => ({ data: undefined, response: undefined }));
  if (data) return data;
  if (response?.status !== 401) return 'unavailable';
  forget(checked);
  return 'expired';
}

/** Leaves this browser at once; the server is told too, so the token stops working everywhere. */
export async function signOut() {
  // Another tab may have logged in again since; end the login that is about to be removed.
  const ending = refreshSession();
  remember(null);
  if (!ending || isExpired(ending)) return;
  await logout({
    auth: ending.token,
    // Finish even when the page is closed right after the click.
    keepalive: true,
    signal: AbortSignal.timeout(10_000)
  });
}

/** Follows a login or logout made in another tab while the administration is open. */
export function syncSession(event: StorageEvent) {
  if (event.key === KEY || event.key === null) refreshSession();
}
