<script lang="ts">
  import { resolve } from '$app/paths';
  import { ArrowRight } from '@lucide/svelte';
  import type { LineDetail } from '$lib/api/generated';
  import { createResource } from '$lib/api/resource.svelte';
  import { typeNoun } from '$lib/features/lines/line-style';
  import LinePlate from '$lib/features/timetable/LinePlate.svelte';
  import { czechCount } from '$lib/plural';
  import AdminList from './AdminList.svelte';
  import { fetchLines } from './data';

  const lines = createResource(fetchLines);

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
  resource={lines}
  {text}
>
  {#snippet head()}
    <th scope="col">Linka</th>
    <th scope="col" class="wide">Typ</th>
    <th scope="col">Směry</th>
  {/snippet}
  {#snippet row(line)}
    <th scope="row">
      <a class="line" href={resolve('/(map)/lines/[id]', { id: String(line.id) })}>
        <LinePlate number={line.number} color={line.color} size="md" label />
        <span class="name">{line.name}</span>
      </a>
    </th>
    <td class="wide">{typeNoun(line.type)}</td>
    <td>
      <ul>
        {#each line.routes as route (route.id)}
          <li>
            <ArrowRight class="size-4" aria-hidden="true" />
            <span>{route.direction}</span>
            <span class="stops"
              >{czechCount(route.stops.length, 'zastávka', 'zastávky', 'zastávek')}</span
            >
          </li>
        {:else}
          <li class="stops">Bez trasy</li>
        {/each}
      </ul>
    </td>
  {/snippet}
</AdminList>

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
    flex-wrap: wrap;
    align-items: center;
    gap: 0 0.5rem;
  }
  .stops {
    color: var(--muted-foreground);
  }
  @media (max-width: 639px) {
    /* The directions already name both ends of the line. */
    .name {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  }
</style>
