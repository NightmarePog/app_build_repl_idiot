<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import type { User } from '$lib/api/generated';
  import AdminShell from '$lib/features/admin/AdminShell.svelte';
  import AdminUnavailable from '$lib/features/admin/AdminUnavailable.svelte';
  import { verifySession } from '$lib/features/admin/session.svelte';
  import { withQuery } from '$lib/links';

  let { children } = $props();

  /**
   * The login lives in the browser, so it is checked there. Until the server confirms it, only
   * this status exists: no section is created, so none can show or request anything.
   */
  let user = $state.raw<User | null>(null);
  let unavailable = $state(false);
  let left = false;

  async function verify() {
    unavailable = false;
    const result = await verifySession();
    if (left) return;
    if (typeof result === 'object') user = result;
    else if (result === 'unavailable') unavailable = true;
    else {
      const login = resolve('/admin/login');
      await goto(result === 'expired' ? withQuery(login, { vyprselo: 1 }) : login, {
        replaceState: true
      });
    }
  }
  onMount(() => {
    void verify();
    return () => (left = true);
  });
</script>

{#if user}
  <AdminShell {user}>{@render children()}</AdminShell>
{:else if unavailable}
  <AdminUnavailable outage onretry={verify} />
{:else}
  <div class="checking">
    <p role="status"><span class="spinner" aria-hidden="true"></span>Ověřuji přihlášení</p>
  </div>
{/if}

<svelte:head>
  {#if !user && !unavailable}<title>Administrace | TdA</title>{/if}
  <meta name="robots" content="noindex" />
</svelte:head>

<style>
  .checking {
    display: grid;
    place-items: center;
    min-height: 50vh;
  }
  p {
    display: inline-flex;
    align-items: center;
    gap: 0.75rem;
    color: var(--muted-foreground);
    font-weight: var(--weight-strong);
  }
  .spinner {
    width: 1.25rem;
    height: 1.25rem;
    border: 3px solid var(--border);
    border-top-color: var(--primary);
    border-radius: 50%;
    animation: spin 0.9s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(1turn);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .spinner {
      animation-duration: 3s;
    }
  }
</style>
