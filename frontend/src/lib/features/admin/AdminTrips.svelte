<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { ArrowRight, Trash2 } from '@lucide/svelte';
  import type { TripSummary } from '$lib/api/generated';
  import { createResource } from '$lib/api/resource.svelte';
  import LinePlate from '$lib/features/timetable/LinePlate.svelte';
  import { dayLabel } from '$lib/features/timetable/time';
  import { czechCount } from '$lib/plural';
  import { withQuery } from '$lib/links';
  import { Button } from '$lib/ui/button';
  import AdminList from './AdminList.svelte';
  import DeleteTrip from './DeleteTrip.svelte';
  import { fetchTrips } from './data';
  import { announce } from './notice.svelte';

  const LIST = resolve('/admin/trips');
  const trips = createResource(fetchTrips);
  let deleting = $state.raw<TripSummary | null>(null);

  /** Only the trips of one route, when another page sent the administrator to them. */
  const route = $derived(page.url.searchParams.get('trasa'));
  const scope = $derived.by(() => {
    if (!route) return undefined;
    const keep = (trip: TripSummary) => String(trip.route_id) === route;
    const first = trips.data?.find(keep);
    return {
      keep,
      label: first
        ? `Jen linka ${first.line.number} směr ${first.destination.name}`
        : 'Jen vybraná trasa',
      all: { href: LIST, label: 'Zobrazit všechny' }
    };
  });

  const text = (trip: TripSummary) =>
    [
      trip.departure_time,
      trip.line.number,
      trip.origin.name,
      trip.destination.name,
      trip.block_ref ?? ''
    ].join(' ');
</script>

<AdminList
  title="Spoje"
  searchLabel="Hledat čas, linku, zastávku"
  count={(rows) => czechCount(rows, 'spoj', 'spoje', 'spojů')}
  empty={route ? 'Po téhle trase nic nejezdí' : 'Zatím tu není žádný spoj'}
  add={{
    href: withQuery(resolve('/admin/trips/new'), { trasa: route }),
    label: 'Přidat spoj'
  }}
  {scope}
  resource={trips}
  {text}
>
  {#snippet head()}
    <th scope="col" class="time">Odjezd</th>
    <th scope="col" class="plate-column">Linka</th>
    <th scope="col">Trasa</th>
    <th scope="col" class="wide">Vůz</th>
    <th scope="col" class="action"><span class="sr-only">Smazat</span></th>
  {/snippet}
  {#snippet row(trip)}
    <th scope="row">
      <a
        href={withQuery(resolve('/admin/(app)/trips/[id]', { id: String(trip.id) }), {
          trasa: route
        })}>{trip.departure_time}</a
      >
      {#if trip.departure_day_offset}<span class="day">{dayLabel(trip.departure_day_offset)}</span
        >{/if}
    </th>
    <td><LinePlate number={trip.line.number} color={trip.line.color} size="sm" label /></td>
    <td>
      <span class="route">
        <span>{trip.origin.name}</span>
        <span class="to"
          ><ArrowRight class="size-4" aria-hidden="true" /><span class="sr-only">směr </span>{trip
            .destination.name}</span
        >
      </span>
    </td>
    <td class="wide">
      {#if trip.block_ref}{trip.block_ref}{:else}<span class="none">Nepřidělen</span>{/if}
    </td>
    <td class="action">
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Smazat spoj linky ${trip.line.number} s odjezdem ${trip.departure_time}`}
        title="Smazat"
        onclick={() => (deleting = trip)}
      >
        <Trash2 aria-hidden="true" />
      </Button>
    </td>
  {/snippet}
</AdminList>

{#if deleting}
  {@const { line, departure_time } = deleting}
  <DeleteTrip
    trip={deleting}
    onclose={() => (deleting = null)}
    ondeleted={() => {
      announce(LIST, {
        text: `Spoj linky ${line.number} s odjezdem ${departure_time} je smazaný.`
      });
      deleting = null;
      trips.retry();
    }}
  />
{/if}

<style>
  /* Fixed first columns keep the route next to the line it belongs to. */
  @media (min-width: 640px) {
    .time {
      width: 18%;
    }
    .plate-column {
      width: 14%;
    }
    .wide {
      width: 24%;
    }
  }
  .day {
    display: block;
    color: var(--muted-foreground);
    font-size: var(--fs-xs);
  }
  .none {
    color: var(--muted-foreground);
  }
  .route {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.5rem;
  }
  .to {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }
</style>
