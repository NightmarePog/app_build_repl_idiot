import { redirect } from '@sveltejs/kit';
import { browser } from '$app/environment';
import { resolve } from '$app/paths';
import { refreshSession } from '$lib/features/admin/session.svelte';

/** Rendered in the browser only, so the password form never exists without its script. */
export const ssr = false;

/** Already logged in: /admin checks the token and comes back here if it is no longer valid. */
export function load() {
  if (browser && refreshSession()) redirect(307, resolve('/admin'));
}
