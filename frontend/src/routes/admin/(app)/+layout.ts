import { error, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { verifySession } from '$lib/features/admin/session.svelte';
import { withQuery } from '$lib/links';

/** Nothing in the administration renders before the server confirms the login. */
export async function load({ fetch }) {
  const user = await verifySession(fetch);
  if (user === 'none') redirect(307, resolve('/admin/login'));
  if (user === 'expired') redirect(307, withQuery(resolve('/admin/login'), { vyprselo: 1 }));
  if (user === 'unavailable') error(503, 'Server neodpovídá');
  return { user };
}
