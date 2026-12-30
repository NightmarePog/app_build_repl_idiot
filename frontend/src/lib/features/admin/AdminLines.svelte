<script lang="ts">
  import { resolve } from '$app/paths';
  import { ArrowRight, Trash2 } from '@lucide/svelte';
  import type { LineDetail } from '$lib/api/generated';
  import { createResource } from '$lib/api/resource.svelte';
  import { typeNoun } from '$lib/features/lines/line-style';
  import LinePlate from '$lib/features/timetable/LinePlate.svelte';
  import { czechCount } from '$lib/plural';
  import { Button } from '$lib/ui/button';
  import AdminList from './AdminList.svelte';
  import DeleteLine from './DeleteLine.svelte';
  import { fetchLines } from './data';
  import { capital } from './line-input';
  import { announce } from './notice.svelte';

  const lines = createResource(fetchLines);
  let deleting = $state.raw<LineDetail | null>(null);

  const text = (line: LineDetail) =>
    [
      line.number,
      line.name,
      typeNoun(line.type),
      ...line.routes.flatMap((route) => route.stops.map((stop) => stop.name))
    ].join(' ');
</script>

<AdminList
  title="Linky"
  searchLabel="Hledat linku nebo zastávku"
  count={(rows) => czechCount(rows, 'linka', 'linky', 'linek')}
  empty="Zatím tu není žádná linka"
  add={{ href: resolve('/admin/lines/new'), label: 'Přidat linku' }}
  resource={lines}
  {text}
>
  {#snippet head()}
    <th scope="col">Linka</th>
    <th scope="col" class="wide">Typ</th>
    <th scope="col">Směry</th>
    <th scope="col" class="action"><span class="sr-only">Smazat</span></th>
  {/snippet}
  {#snippet row(line)}
    <th scope="row">
      <a class="line" href={resolve('/admin/(app)/lines/[id]', { id: String(line.id) })}>
        <LinePlate number={line.number} color={line.color} size="md" label />
        <span class="name">{line.name}</span>
      </a>
    </th>
    <td class="wide">{capital(typeNoun(line.type))}</td>
    <td>
      <a class="title" href={resolve('/admin/(app)/lines/[id]', { id: String(line.id) })}
        >{line.name}</a
      >
      <ul>
        {#each line.routes as route (route.id)}
          <li>
            <ArrowRight class="size-4" aria-hidden="true" />
            <span class="route">
              <span>{route.direction}</span>
              <span class="stops"
                >{czechCount(route.stops.length, 'zastávka', 'zastávky', 'zastávek')}</span
              >
            </span>
          </li>
        {:else}
          <li class="stops">Bez trasy</li>
        {/each}
      </ul>
    </td>
    <td class="action">
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Smazat linku ${line.number}`}
        title="Smazat"
        onclick={() => (deleting = line)}
      >
        <Trash2 aria-hidden="true" />
      </Button>
    </td>
  {/snippet}
</AdminList>

{#if deleting}
  {@const { number } = deleting}
  <DeleteLine
    line={deleting}
    onclose={() => (deleting = null)}
    ondeleted={() => {
      announce(resolve('/admin/lines'), { text: `Linka ${number} je smazaná.` });
      deleting = null;
      lines.retry();
    }}
  />
{/if}

<style>
  .line {
    display: inline-flex;
    align-items: center;
    gap: 0.75rem;
  }
  ul {
    display: grid;
    gap: 0.25rem;
  }
  li {
    display: flex;
    gap: 0.5rem;
  }
  li :global(svg) {
    flex: none;
    margin-top: 0.25rem;
  }
  .route {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.5rem;
  }
  .title {
    display: none;
  }
  .stops {
    color: var(--muted-foreground);
  }
  @media (max-width: 639px) {
    /* No room next to the number: the name goes above the directions. */
    .name {
      display: none;
    }
    .title {
      display: block;
      margin-bottom: 0.25rem;
      font-weight: var(--weight-strong);
    }
  }
</style>
