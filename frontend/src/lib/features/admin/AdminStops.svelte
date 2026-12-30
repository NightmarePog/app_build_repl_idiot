<script lang="ts">
  import { resolve } from '$app/paths';
  import { Trash2 } from '@lucide/svelte';
  import { createResource } from '$lib/api/resource.svelte';
  import { EQUIPMENT } from '$lib/features/stops/amenities';
  import LinePlate from '$lib/features/timetable/LinePlate.svelte';
  import { czechCount } from '$lib/plural';
  import { Button } from '$lib/ui/button';
  import AdminList from './AdminList.svelte';
  import DeleteStop from './DeleteStop.svelte';
  import { fetchStopsWithLines, type StopWithLines } from './data';
  import { announce } from './notice.svelte';

  const stops = createResource(fetchStopsWithLines);
  let deleting = $state.raw<StopWithLines | null>(null);

  const text = (stop: StopWithLines) =>
    [
      stop.name,
      ...stop.lines.map((line) => line.number),
      ...EQUIPMENT.filter(({ field }) => stop[field]).map(({ label }) => label)
    ].join(' ');
</script>

<AdminList
  title="Zastávky"
  searchLabel="Hledat zastávku"
  count={(rows) => czechCount(rows, 'zastávka', 'zastávky', 'zastávek')}
  empty="Zatím tu není žádná zastávka"
  add={{ href: resolve('/admin/stops/new'), label: 'Přidat zastávku' }}
  resource={stops}
  {text}
>
  {#snippet head()}
    <th scope="col" class="name">Název</th>
    <th scope="col">Linky</th>
    {#each EQUIPMENT as { value, label } (value)}
      <th scope="col" class="equipment">{label}</th>
    {/each}
    <th scope="col" class="action"><span class="sr-only">Smazat</span></th>
  {/snippet}
  {#snippet row(stop)}
    <th scope="row"
      ><a href={resolve('/admin/(app)/stops/[id]', { id: String(stop.id) })}>{stop.name}</a></th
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
    {#each EQUIPMENT as { value, field, icon: Icon } (value)}
      <td class="equipment">
        {#if stop[field]}<Icon class="size-5" aria-hidden="true" />{/if}
        <span class="sr-only">{stop[field] ? 'ano' : 'ne'}</span>
      </td>
    {/each}
    <td class="action">
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Smazat zastávku ${stop.name}`}
        title="Smazat"
        onclick={() => (deleting = stop)}
      >
        <Trash2 aria-hidden="true" />
      </Button>
    </td>
  {/snippet}
</AdminList>

{#if deleting}
  {@const { name } = deleting}
  <DeleteStop
    stop={deleting}
    onclose={() => (deleting = null)}
    ondeleted={() => {
      deleting = null;
      announce({ text: `Zastávka ${name} je smazaná.` });
      stops.retry();
    }}
  />
{/if}

<style>
  .plates {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    /* Two plates side by side, however narrow the column. */
    min-width: 3.75rem;
  }
  .none {
    color: var(--muted-foreground);
  }
  /* Narrow headings in two lines, each over its own icons. */
  th.equipment {
    width: 6.5rem;
    line-height: 1.25;
    white-space: normal;
  }
  th.equipment,
  td.equipment {
    padding-inline: 0.5rem;
    text-align: center;
  }
  .equipment :global(svg) {
    margin-inline: auto;
  }
  th.action,
  td.action {
    width: 4rem;
    padding-block: 0.25rem;
    padding-left: 0;
    text-align: right;
  }
  td.action {
    color: var(--muted-foreground);
  }
  /* Without room for all of them the equipment is left to the stop's own page. */
  @container (max-width: 56rem) {
    th.equipment,
    td.equipment {
      display: none;
    }
  }
  @media (max-width: 639px) {
    th.action,
    td.action {
      width: 3.25rem;
      padding-right: 0.25rem;
    }
  }
</style>
