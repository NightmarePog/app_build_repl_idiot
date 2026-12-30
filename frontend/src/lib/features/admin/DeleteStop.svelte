<script lang="ts">
  import { resolve } from '$app/paths';
  import { ArrowLeftRight } from '@lucide/svelte';
  import { deleteStop, type Stop, type StopInUseError } from '$lib/api/generated';
  import LinePlate from '$lib/features/timetable/LinePlate.svelte';
  import DeleteRecord from './DeleteRecord.svelte';

  /** Asks before deleting a stop; a stop on a route stays, with the lines that need it named. */
  let {
    stop,
    onclose,
    ondeleted
  }: { stop: Pick<Stop, 'id' | 'name'>; onclose: () => void; ondeleted: () => void } = $props();
</script>

<DeleteRecord
  title={`Smazat zastávku ${stop.name}?`}
  kept="Zastávka zůstala"
  call={(signal) => deleteStop({ path: { id: stop.id }, signal })}
  refusedTitle="Zastávku nejde smazat"
  {onclose}
  {ondeleted}
>
  <p>
    Smazání nejde vrátit zpět. Pokud tu staví některá linka, musíte zastávku nejdřív odebrat z její
    trasy.
  </p>
  {#snippet refused({ lines }: StopInUseError)}
    <p>
      {stop.name} leží na trase {lines.length === 1 ? 'této linky' : 'těchto linek'}:
    </p>
    <ul>
      {#each lines as line (line.id)}
        <li>
          <a href={resolve('/admin/(app)/lines/[id]', { id: String(line.id) })}>
            <LinePlate number={line.number} color={line.color} size="md" label />
            <span class="ends">
              {#each line.name.split(' – ') as end, index (index)}
                <span
                  >{#if index}<ArrowLeftRight class="size-4" aria-hidden="true" />{/if}{end}</span
                >
              {/each}
            </span>
          </a>
        </li>
      {/each}
    </ul>
    <p>
      Nejdřív ji odeberte z {lines.length === 1 ? 'její trasy' : 'jejich tras'}, potom ji půjde
      smazat.
    </p>
  {/snippet}
</DeleteRecord>

<style>
  ul {
    display: grid;
    gap: 0.5rem;
  }
  a {
    display: inline-flex;
    align-items: center;
    gap: 0.75rem;
    color: var(--primary);
    font-weight: var(--weight-strong);
  }
  .ends {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.5rem;
  }
  .ends span {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }
  a:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
