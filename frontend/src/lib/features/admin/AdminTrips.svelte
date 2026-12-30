<script lang="ts">
  import { resolve } from '$app/paths';
  import { ArrowRight } from '@lucide/svelte';
  import type { TripSummary } from '$lib/api/generated';
  import { createResource } from '$lib/api/resource.svelte';
  import LinePlate from '$lib/features/timetable/LinePlate.svelte';
  import { dayLabel } from '$lib/features/timetable/time';
  import { czechCount } from '$lib/plural';
  import AdminList from './AdminList.svelte';
  import { fetchTrips } from './data';

  const trips = createResource(fetchTrips);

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
  searchLabel="Hledat spoj"
  count={(rows) => czechCount(rows, 'spoj', 'spoje', 'spojů')}
  empty="Zatím tu není žádný spoj"
  resource={trips}
  {text}
>
  {#snippet head()}
    <th scope="col" class="time">Odjezd</th>
    <th scope="col" class="plate-column">Linka</th>
    <th scope="col">Trasa</th>
    <th scope="col" class="wide">Vůz</th>
  {/snippet}
  {#snippet row(trip)}
    <th scope="row">
      <a href={resolve('/(map)/trips/[id]', { id: String(trip.id) })}>{trip.departure_time}</a>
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
    <td class="wide">{trip.block_ref ?? 'Nepřidělen'}</td>
  {/snippet}
</AdminList>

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
