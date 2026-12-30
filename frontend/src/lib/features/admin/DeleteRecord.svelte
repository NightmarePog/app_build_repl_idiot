<script lang="ts" generics="Conflict">
  import type { Snippet } from 'svelte';
  import ConfirmDialog from './ConfirmDialog.svelte';
  import { save } from './save';

  /** Asks before deleting a record; one that others depend on stays, and the dialog says why. */
  let {
    title,
    kept,
    call,
    refusedTitle,
    refused,
    onclose,
    ondeleted,
    children
  }: {
    /** "Smazat zastávku Kernel Hub?" */
    title: string;
    /** "Zastávka zůstala", said when nothing was deleted. */
    kept: string;
    call: (signal: AbortSignal) => Promise<{ error?: unknown; response?: Response }>;
    /** "Zastávku nejde smazat", for records that others can depend on. */
    refusedTitle?: string;
    /** What has to be done first, from the server's answer. */
    refused?: Snippet<[Conflict]>;
    onclose: () => void;
    ondeleted: () => void;
    children: Snippet;
  } = $props();

  let busy = $state(false);
  let conflict = $state.raw<{ body: Conflict } | null>(null);
  let failure = $state<'login' | 'unavailable' | null>(null);

  async function remove() {
    if (busy) return;
    busy = true;
    failure = null;
    const result = await save<unknown, Conflict>(call);
    busy = false;
    // Deleted by somebody else a moment ago: the result is what was asked for.
    if (result.kind === 'done' || result.kind === 'missing') ondeleted();
    else if (result.kind === 'conflict' && refused) conflict = result;
    else failure = result.kind === 'login' ? 'login' : 'unavailable';
  }
</script>

{#if conflict && refused}
  <ConfirmDialog title={refusedTitle ?? title} dismiss="Rozumím" {onclose}>
    {@render refused(conflict.body)}
  </ConfirmDialog>
{:else}
  <ConfirmDialog {title} confirm="Smazat" {busy} onconfirm={remove} {onclose}>
    {@render children()}
    {#if failure}
      <p class="error" role="alert">
        {failure === 'login'
          ? `Přihlášení vypršelo. ${kept}, přihlaste se prosím znovu.`
          : `Server neodpovídá. ${kept}, zkuste to prosím za chvíli znovu.`}
      </p>
    {/if}
  </ConfirmDialog>
{/if}

<style>
  .error {
    color: var(--destructive);
    font-weight: var(--weight-semibold);
  }
</style>
