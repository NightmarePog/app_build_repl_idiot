<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { ArrowLeftRight, Check } from '@lucide/svelte';
  import type { TripSummary } from '$lib/api/generated';
  import { createResource } from '$lib/api/resource.svelte';
  import LoadingState from '$lib/components/LoadingState.svelte';
  import PageHeader from '$lib/components/PageHeader.svelte';
  import PageState from '$lib/components/PageState.svelte';
  import { loadNetwork } from '$lib/features/network/lines.svelte';
  import { mapPosition } from '$lib/features/network/place';
  import TransitMap from '$lib/features/network/TransitMap.svelte';
  import LinePlate from '$lib/features/timetable/LinePlate.svelte';
  import { PAGE_KINDS } from '$lib/page-kinds';
  import { fetchLines, fetchStops, fetchTrips, withLines } from './data';
  import { lineOverviews, loose } from './overview';

  /** What runs today at a glance, and what is not connected to the network yet. */
  const network = createResource(async (signal) => {
    const [stops, lines, trips] = await Promise.all([
      fetchStops(signal),
      fetchLines(signal),
      fetchTrips(signal)
    ]);
    const rows = lineOverviews(lines, trips);
    return {
      rows,
      loose: loose(withLines(stops, lines), rows),
      placed: stops.filter((stop) => mapPosition(stop.x, stop.y))
    };
  });

  // The map draws the same lines the passengers see.
  $effect(() => void loadNetwork());
</script>

<svelte:head><title>Administrace | TdA</title></svelte:head>

<PageHeader kind={PAGE_KINDS.admin.label} icon={PAGE_KINDS.admin.icon} title="Dopravní síť" />

{#snippet departure(trip: TripSummary | null)}
  {#if trip}
    <a href={resolve('/(map)/trips/[id]', { id: String(trip.id) })}>{trip.departure_time}</a>
  {:else}
    <span class="none">Nejede</span>
  {/if}
{/snippet}

{#if network.error}
  <PageState title="Přehled se nepodařilo načíst" error onretry={network.retry} />
{:else if !network.data}
  <LoadingState label="Načítám přehled" />
{:else}
  {@const { rows, loose, placed } = network.data}
  {#if rows.length}
    <div class="sheet">
      <table>
        <caption class="sr-only">Provoz linek</caption>
        <thead>
          <tr>
            <th scope="col">Linka</th>
            <th scope="col" class="number trips">Spojů</th>
            <th scope="col" class="number">První</th>
            <th scope="col" class="number">Poslední</th>
          </tr>
        </thead>
        <tbody>
          {#each rows as { line, ends, trips, first, last } (line.id)}
            <tr>
              <th scope="row">
                <a class="line" href={resolve('/admin/(app)/lines/[id]', { id: String(line.id) })}>
                  <LinePlate number={line.number} color={line.color} size="md" label />
                  <span class="ends">
                    {#if ends}
                      <span>{ends.from}</span>
                      <span class="to"
                        ><ArrowLeftRight class="size-4" aria-hidden="true" />{ends.to}</span
                      >
                    {:else}
                      Bez trasy
                    {/if}
                  </span>
                </a>
              </th>
              <td class="number trips"><strong>{trips}</strong></td>
              <td class="number">{@render departure(first)}</td>
              <td class="number">{@render departure(last)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <PageState title="Zatím tu není žádná linka" />
  {/if}

  <div class="below">
    {#if rows.length || loose.stops.length}
      <section>
        <h2 class="section-title">Ke kontrole</h2>
        {#if loose.stops.length || loose.lines.length}
          <dl>
            {#if loose.stops.length}
              <dt>Zastávky bez linky</dt>
              <dd>
                {#each loose.stops as stop (stop.id)}
                  <a href={resolve('/admin/(app)/stops/[id]', { id: String(stop.id) })}
                    >{stop.name}</a
                  >
                {/each}
              </dd>
            {/if}
            {#if loose.lines.length}
              <dt>Linky bez spojů</dt>
              <dd>
                {#each loose.lines as line (line.id)}
                  <a
                    class="line"
                    href={resolve('/admin/(app)/lines/[id]', { id: String(line.id) })}
                  >
                    <LinePlate number={line.number} color={line.color} size="sm" label />{line.name}
                  </a>
                {/each}
              </dd>
            {/if}
          </dl>
        {:else}
          <p class="fine"><Check aria-hidden="true" />Všechno v pořádku</p>
        {/if}
      </section>
    {/if}
    <section>
      <h2 class="section-title">Mapa sítě</h2>
      <div class="map">
        <TransitMap
          compact
          label="Mapa sítě"
          stops={placed}
          legend={false}
          onselect={(stop) => goto(resolve('/admin/(app)/stops/[id]', { id: String(stop.id) }))}
        />
      </div>
    </section>
  </div>
{/if}

<style>
  /* The same paper sheet as the section lists. */
  .sheet {
    overflow: hidden;
    border: 1px solid var(--border);
    border-top: 6px solid var(--primary);
    border-radius: var(--radius);
    background: var(--card);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    text-align: left;
  }
  th,
  td {
    padding: 0.875rem 1rem;
  }
  thead th {
    padding-block: 0.75rem;
    border-bottom: 1px solid var(--border);
    color: var(--muted-foreground);
    font-size: var(--fs-sm);
    font-weight: var(--weight-strong);
    white-space: nowrap;
  }
  tbody th {
    font-weight: var(--weight-strong);
  }
  tbody tr + tr {
    border-top: 1px solid var(--border);
  }
  .number {
    width: 16%;
    text-align: right;
  }
  td.number {
    font-size: var(--fs-lg);
  }
  a {
    color: var(--primary);
    text-underline-offset: 3px;
  }
  a:hover {
    text-decoration: underline;
  }
  .line {
    display: inline-flex;
    align-items: center;
    gap: 0.75rem;
  }
  .ends {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.5rem;
  }
  .to {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }
  .none {
    color: var(--muted-foreground);
    font-size: var(--fs-base);
  }
  .below {
    display: grid;
    column-gap: 2rem;
  }
  section {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .map {
    --map-ratio: 1;
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: var(--radius);
  }
  /* The table stays the main thing on the page; enlarged, the map takes the whole screen. */
  @media (min-width: 640px) {
    .map :global(.transit-map:not(.expanded) :is(.network-map, .placeholder)) {
      height: 20rem;
      aspect-ratio: auto;
    }
  }
  @media (min-width: 1100px) {
    .below:has(section + section) {
      grid-template-columns: 2fr 3fr;
    }
  }
  dl {
    display: grid;
    gap: 0.25rem;
  }
  dt {
    font-weight: var(--weight-strong);
  }
  dd {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1.25rem;
    margin-bottom: 0.75rem;
  }
  .fine {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: clamp(14rem, 30vh, 20rem);
    font-size: var(--fs-2xl);
    font-weight: var(--weight-strong);
    text-align: center;
  }
  .fine :global(svg) {
    width: 8rem;
    height: 8rem;
    /* The icon has empty space of its own under the mark. */
    margin-bottom: -1rem;
    color: var(--status-ok);
  }
  @media (max-width: 639px) {
    th,
    td {
      padding-inline: 0.5rem;
    }
    th:first-child {
      padding-left: 0.75rem;
    }
    .number:last-child {
      padding-right: 0.75rem;
    }
    td.number {
      font-size: var(--fs-base);
    }
    .number {
      width: auto;
    }
    /* Both ends of the line on two whole lines; the trip count is on the Spoje page. */
    .trips,
    .to :global(svg) {
      display: none;
    }
    .ends {
      flex-direction: column;
      line-height: 1.35;
      white-space: nowrap;
    }
  }
  @media (max-width: 379px) {
    .ends {
      gap: 0.375rem;
      line-height: 1.2;
      white-space: normal;
    }
  }
</style>
