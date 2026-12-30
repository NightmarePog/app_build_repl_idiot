<script lang="ts">
  import { resolve } from '$app/paths';
  import { ArrowRight } from '@lucide/svelte';
  import { deleteLine, type LineDetail } from '$lib/api/generated';
  import DeleteRecord from './DeleteRecord.svelte';
  import { boundLabel } from './line-input';

  /** Asks before deleting a line; one with routes stays, and the dialog leads to them. */
  let {
    line,
    onclose,
    ondeleted
  }: { line: LineDetail; onclose: () => void; ondeleted: () => void } = $props();
</script>

<DeleteRecord
  title={`Smazat linku ${line.number}?`}
  kept="Linka zůstala"
  call={(signal) => deleteLine({ path: { id: line.id }, signal })}
  refusedTitle="Linku nejde smazat"
  {onclose}
  {ondeleted}
>
  <p>Smazání nejde vrátit zpět. Pokud má linka trasy, musíte je smazat nejdřív.</p>
  {#snippet refused()}
    <p>
      Linka {line.number} má ještě {line.routes.length > 1 ? 'trasy' : 'trasu'}:
    </p>
    <ul>
      {#each line.routes as route (route.id)}
        <li>
          <a
            href={resolve('/admin/(app)/lines/[id]/routes/[route]', {
              id: String(line.id),
              route: String(route.id)
            })}
            >{boundLabel(route.bound)}<ArrowRight
              class="size-4"
              aria-hidden="true"
            />{route.direction}</a
          >
        </li>
      {/each}
    </ul>
    <p>
      Nejdřív smažte {line.routes.length > 1 ? 'jejich' : 'její'}
      <a href={resolve('/admin/trips')}>spoje</a>
      a potom {line.routes.length > 1 ? 'obě trasy' : 'trasu'}. Linku bez tras už smazat půjde.
    </p>
  {/snippet}
</DeleteRecord>

<style>
  ul {
    display: grid;
    gap: 0.5rem;
  }
  a {
    color: var(--primary);
    font-weight: var(--weight-strong);
    text-underline-offset: 3px;
  }
  li a {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }
  a:hover,
  p a {
    text-decoration: underline;
  }
</style>
