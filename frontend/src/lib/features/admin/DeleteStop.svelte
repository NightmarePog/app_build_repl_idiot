<script lang="ts">
  import { resolve } from '$app/paths';
  import { ArrowLeftRight } from '@lucide/svelte';
  import { deleteStop, type Line, type Stop, type StopInUseError } from '$lib/api/generated';
  import LinePlate from '$lib/features/timetable/LinePlate.svelte';
  import ConfirmDialog from './ConfirmDialog.svelte';
  import { save } from './save';

  /** Asks before deleting a stop; a stop on a route stays, with the lines that need it named. */
  let {
    stop,
    onclose,
    ondeleted
  }: { stop: Pick<Stop, 'id' | 'name'>; onclose: () => void; ondeleted: () => void } = $props();

  let busy = $state(false);
  let lines = $state.raw<Line[]>([]);
  let failure = $state<'login' | 'unavailable' | null>(null);

  async function remove() {
    if (busy) return;
    busy = true;
    failure = null;
    const result = await save<unknown, StopInUseError>((signal) =>
      deleteStop({ path: { id: stop.id }, signal })
    );
    busy = false;
    // Deleted by somebody else a moment ago: the result is what was asked for.
    if (result.kind === 'done' || result.kind === 'missing') ondeleted();
    else if (result.kind === 'conflict') lines = result.body.lines;
    else failure = result.kind === 'login' ? 'login' : 'unavailable';
  }
</script>

{#if lines.length}
  <ConfirmDialog title="Zastávku nejde smazat" dismiss="Rozumím" {onclose}>
    <p>
      {stop.name} leží na trase {lines.length === 1 ? 'této linky' : 'těchto linek'}:
    </p>
    <ul>
      {#each lines as line (line.id)}
        <li>
          <a href={resolve('/(map)/lines/[id]', { id: String(line.id) })}>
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
  </ConfirmDialog>
{:else}
  <ConfirmDialog
    title={`Smazat zastávku ${stop.name}?`}
    confirm="Smazat"
    {busy}
    onconfirm={remove}
    {onclose}
  >
    <p>
      Smazání nejde vrátit zpět. Pokud tu staví některá linka, musíte zastávku nejdřív odebrat z
      její trasy.
    </p>
    {#if failure}
      <p class="error" role="alert">
        {failure === 'login'
          ? 'Přihlášení vypršelo. Zastávka zůstala, přihlaste se prosím znovu.'
          : 'Server neodpovídá, zastávka zůstala. Zkuste to prosím za chvíli znovu.'}
      </p>
    {/if}
  </ConfirmDialog>
{/if}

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
  .error {
    color: var(--destructive);
    font-weight: var(--weight-semibold);
  }
</style>
