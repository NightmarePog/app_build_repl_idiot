<script lang="ts">
  import type { Snippet } from 'svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { LayoutGrid, LogOut } from '@lucide/svelte';
  import type { User } from '$lib/api/generated';
  import { PAGE_KINDS } from '$lib/page-kinds';
  import { Button } from '$lib/ui/button';
  import { currentSession, signOut, syncSession } from './session.svelte';
  import { withQuery } from '$lib/links';

  let { user, children }: { user: User; children: Snippet } = $props();

  const SECTIONS = [
    { href: resolve('/admin'), label: 'Přehled', icon: LayoutGrid },
    { href: resolve('/admin/stops'), label: 'Zastávky', icon: PAGE_KINDS.stops.icon },
    { href: resolve('/admin/lines'), label: 'Linky', icon: PAGE_KINDS.lines.icon },
    { href: resolve('/admin/trips'), label: 'Spoje', icon: PAGE_KINDS.trip.icon }
  ];

  /** A record's own page keeps its section marked, without claiming to be it. */
  const current = (href: string) =>
    page.url.pathname === href
      ? 'page'
      : href !== SECTIONS[0].href && page.url.pathname.startsWith(`${href}/`)
        ? 'true'
        : undefined;

  let leaving = false;
  async function leave() {
    leaving = true;
    // The login is gone from this browser before the request is sent, so do not wait for it.
    void signOut().catch(() => {});
    await goto(resolve('/admin/login'), { replaceState: true });
  }

  // Logged out in another tab: this one follows.
  $effect(() => {
    if (!currentSession() && !leaving) void goto(resolve('/admin/login'), { replaceState: true });
  });

  // The token has a fixed lifetime; leave when it ends instead of failing on the next action.
  $effect(() => {
    const session = currentSession();
    if (!session) return;
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      const left = session.expiresAt - Date.now();
      // Browsers fire a timer longer than 2^31 - 1 ms (24.8 days) at once, so wait in steps.
      if (left > 0) timer = setTimeout(wait, Math.min(left, 2 ** 31 - 1));
      else {
        leaving = true;
        void signOut();
        void goto(withQuery(resolve('/admin/login'), { vyprselo: 1 }), { replaceState: true });
      }
    };
    wait();
    return () => clearTimeout(timer);
  });
</script>

<svelte:window onstorage={syncSession} />

<div class="admin">
  <aside>
    <nav aria-label="Administrace">
      {#each SECTIONS as { href, label, icon: Icon } (href)}
        <!-- Every href comes from resolve() above. -->
        <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
        <a {href} aria-current={current(href)}>
          <Icon class="size-5" aria-hidden="true" /><span>{label}</span>
        </a>
      {/each}
    </nav>
    <div class="account">
      <p><span class="caption">Přihlášený účet</span><strong>{user.username}</strong></p>
      <Button variant="outline" onclick={leave}>
        <LogOut data-icon="inline-start" aria-hidden="true" />Odhlásit se
      </Button>
    </div>
  </aside>
  <div class="content">{@render children()}</div>
</div>

<style>
  .admin {
    display: grid;
    grid-template-columns: 14rem minmax(0, 1fr);
    gap: 3rem;
    align-items: start;
  }
  aside {
    position: sticky;
    top: calc(var(--header-h) + 2.5rem);
    display: grid;
    gap: 1.5rem;
    /* Stays still while the section beside it changes. */
    view-transition-name: admin-nav;
  }
  :global(::view-transition-group(admin-nav)),
  :global(::view-transition-new(admin-nav)) {
    animation: none;
  }
  :global(::view-transition-old(admin-nav)) {
    display: none;
  }
  nav {
    display: grid;
    gap: 0.25rem;
  }
  nav a {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-height: 2.75rem;
    padding: 0 0.875rem;
    border-radius: var(--radius);
    color: var(--muted-foreground);
    font-weight: var(--weight-strong);
    transition:
      color var(--motion-fast) var(--ease-out),
      background-color var(--motion-fast) var(--ease-out);
  }
  nav a:hover {
    background: var(--muted);
    color: var(--foreground);
  }
  nav a[aria-current] {
    background: var(--primary);
    color: var(--primary-foreground);
  }
  .account {
    display: grid;
    gap: 0.75rem;
    padding-top: 1.25rem;
    border-top: 1px solid var(--border);
  }
  .account p {
    display: grid;
    padding-left: 0.875rem;
    line-height: 1.35;
    overflow-wrap: anywhere;
  }
  .account .caption {
    color: var(--muted-foreground);
    font-size: var(--fs-sm);
  }

  @media (max-width: 859px) {
    .admin {
      grid-template-columns: minmax(0, 1fr);
      gap: 1.25rem;
    }
    /* The navigation right above already says where this is; leave the room to the data. */
    .content :global(.type-tag) {
      display: none;
    }
    .content :global(.page-header) {
      margin-bottom: 1rem;
    }
    aside {
      position: static;
      gap: 0.75rem;
    }
    .account {
      order: -1;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      padding: 0;
      border: 0;
    }
    .account p {
      grid-template-columns: auto 1fr;
      gap: 0.375rem;
      align-items: baseline;
      padding: 0;
    }
    nav {
      grid-template-columns: repeat(4, minmax(0, 1fr));
      padding: 0.25rem;
      border-radius: var(--radius);
      background: var(--muted);
    }
    nav a {
      justify-content: center;
      gap: 0.5rem;
      padding: 0 0.25rem;
    }
  }
  @media (max-width: 519px) {
    nav a :global(svg) {
      display: none;
    }
  }
</style>
