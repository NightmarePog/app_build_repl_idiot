import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { refreshSession } from '$lib/features/admin/session.svelte';

/** Already logged in: /admin checks the token and comes back here if it is no longer valid. */
export function load() {
  if (refreshSession()) redirect(307, resolve('/admin'));
}
