<script lang="ts">
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
  import { Lock, Pencil, Plus, Trash2 } from '@lucide/svelte';
  import type { LineDetail, LineRoute, TripSummary } from '$lib/api/generated';
  import { withQuery } from '$lib/links';
  import { czechCount } from '$lib/plural';
  import { Button } from '$lib/ui/button';
  import DeleteRoute from './DeleteRoute.svelte';
  import RouteStops from './RouteStops.svelte';
  import { BOUNDS } from './line-input';
  import { announce } from './notice.svelte';

  /** The routes of a line, one per direction, with their stops in order. */
  let { line, trips, onchange }: { line: LineDetail; trips: TripSummary[]; onchange: () => void } =
    $props();

  let deleting = $state.raw<LineRoute | null>(null);
  const tripsOf = (route: LineRoute) => trips.filter((trip) => trip.route_id === route.id).length;
</script>

<section aria-labelledby="routes-heading">
  <h2 id="routes-heading" class="section-title">Trasy</h2>
  <div class="routes">
    {#each BOUNDS as { bound, label } (bound)}
      {@const route = line.routes.find((item) => item.bound === bound)}
      <article aria-labelledby={`route-${bound}`}>
        <header>
          <h3 id={`route-${bound}`}>
            {label}{#if route}<span>směr {route.direction}</span>{/if}
          </h3>
          {#if route}
            {@const count = tripsOf(route)}
            <p>
              {czechCount(route.stops.length, 'zastávka', 'zastávky', 'zastávek')},
              <a
                href={withQuery(resolve(count ? '/admin/trips' : '/admin/trips/new'), {
                  trasa: route.id
                })}>{count ? czechCount(count, 'spoj', 'spoje', 'spojů') : 'přidat spoj'}</a
              >
            </p>
          {/if}
        </header>
        {#if route}
          <!-- With trips the stops stay, with both routes the direction does too. -->
          {@const fixed = tripsOf(route) > 0 && line.routes.length > 1}
          <RouteStops stops={route.stops} color={line.color} />
          {#if tripsOf(route)}
            <p class="locked">
              <Lock class="size-4" aria-hidden="true" />Zastávky půjde měnit, až na trase nebudou
              žádné spoje.
            </p>
          {/if}
          <div class="actions">
            <Button
              variant="outline"
              href={resolve('/admin/(app)/lines/[id]/routes/[route]', {
                id: String(line.id),
                route: String(route.id)
              })}
              aria-label={`${fixed ? 'Zobrazit' : 'Upravit'} trasu směr ${route.direction}`}
            >
              {#if fixed}Zobrazit{:else}<Pencil
                  data-icon="inline-start"
                  aria-hidden="true"
                />Upravit{/if}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Smazat trasu směr ${route.direction}`}
              title="Smazat"
              onclick={() => (deleting = route)}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        {:else}
          <p class="none">Tímto směrem linka zatím nejezdí.</p>
          <div class="actions">
            <Button
              variant="outline"
              href={withQuery(
                resolve('/admin/(app)/lines/[id]/routes/new', { id: String(line.id) }),
                { smer: bound }
              )}
              aria-label={`Přidat trasu ${label.toLowerCase()}`}
            >
              <Plus data-icon="inline-start" aria-hidden="true" />Přidat trasu
            </Button>
          </div>
        {/if}
      </article>
    {/each}
  </div>
</section>

{#if deleting}
  {@const { direction } = deleting}
  <DeleteRoute
    route={deleting}
    trips={tripsOf(deleting)}
    onclose={() => (deleting = null)}
    ondeleted={() => {
      announce(page.url.pathname, { text: `Trasa směr ${direction} je smazaná.` });
      deleting = null;
      onchange();
    }}
  />
{/if}

<style>
  .routes {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
    gap: 1rem;
  }
  article {
    display: grid;
    grid-template-rows: auto 1fr;
    align-content: start;
    gap: 1rem;
    padding: 1.25rem 1.5rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--card);
  }
  h3 {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 0.5rem;
    font-size: var(--fs-lg);
    font-weight: var(--font-display-weight);
  }
  h3 span {
    font-weight: var(--weight-semibold);
  }
  header a {
    color: var(--primary);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  header p,
  .none,
  .locked {
    color: var(--muted-foreground);
  }
  .locked {
    display: flex;
    gap: 0.5rem;
    font-size: var(--fs-sm);
    font-weight: var(--weight-semibold);
    line-height: 1.4;
  }
  .locked :global(svg) {
    flex: none;
    margin-top: 0.125rem;
  }
  .actions {
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
  }
  @media (max-width: 639px) {
    article {
      padding: 1rem;
    }
  }
</style>
