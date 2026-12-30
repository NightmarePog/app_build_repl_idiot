<script lang="ts">
  import { resolve } from '$app/paths';
  import { createResource } from '$lib/api/resource.svelte';
  import { AMENITIES } from '$lib/features/stops/amenities';
  import LinePlate from '$lib/features/timetable/LinePlate.svelte';
  import { czechCount } from '$lib/plural';
  import AdminList from './AdminList.svelte';
  import { fetchStopsWithLines, type StopWithLines } from './data';

  const stops = createResource(fetchStopsWithLines);

  const has = (stop: StopWithLines) => AMENITIES.filter(({ field }) => stop[field]);
  const text = (stop: StopWithLines) =>
    [
      stop.name,
      ...stop.lines.map((line) => line.number),
      ...has(stop).map(({ short }) => short)
    ].join(' ');
</script>

<AdminList
  title="Zastávky"
  searchLabel="Hledat zastávku"
  count={(rows) => czechCount(rows, 'zastávka', 'zastávky', 'zastávek')}
  empty="Zatím tu není žádná zastávka"
  resource={stops}
  {text}
>
  {#snippet key()}
    <!-- Narrow tables show the equipment as icons only, so name them once above. -->
    <ul class="key" aria-hidden="true">
      {#each AMENITIES as { value, short, icon: Icon } (value)}
        <li><Icon class="size-4" />{short}</li>
      {/each}
    </ul>
  {/snippet}
  {#snippet head()}
    <th scope="col" class="name">Název</th>
    <th scope="col" class="lines">Linky</th>
    <th scope="col">Vybavení</th>
  {/snippet}
  {#snippet row(stop)}
    <th scope="row"
      ><a href={resolve('/(map)/stops/[id]', { id: String(stop.id) })}>{stop.name}</a></th
    >
    <td>
      <span class="plates">
        {#each stop.lines as line (line.id)}
          <LinePlate number={line.number} color={line.color} size="sm" label />
        {:else}
          <span class="none">Žádná</span>
        {/each}
      </span>
    </td>
    <td>
      <span class="amenities">
        {#each AMENITIES as { value, field, short, icon: Icon } (value)}
          <span class="amenity" class:off={!stop[field]} title={short}>
            <Icon class="size-5" aria-hidden="true" />
            <span class="label"
              >{short}<span class="sr-only">{stop[field] ? '' : ': ne'}</span></span
            >
          </span>
        {/each}
      </span>
    </td>
  {/snippet}
</AdminList>

<style>
  @media (min-width: 640px) {
    .name {
      width: 34%;
    }
    .lines {
      width: 20%;
    }
  }
  .key {
    display: none;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    color: var(--muted-foreground);
    font-size: var(--fs-sm);
  }
  .key li {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
  }
  .plates {
    display: flex;
    gap: 0.25rem;
  }
  .none {
    color: var(--muted-foreground);
  }
  .amenities {
    display: flex;
    gap: 0.5rem 1.25rem;
  }
  .amenity {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    white-space: nowrap;
  }
  /* Fixed slots, so each icon stays in its own column down the table. */
  .amenity.off {
    visibility: hidden;
  }
  @media (max-width: 1099px) {
    .key {
      display: flex;
    }
    .amenities {
      gap: 0.5rem;
    }
    .label {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  }
</style>
