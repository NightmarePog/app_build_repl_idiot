<script lang="ts">
  import type { Snippet } from 'svelte';
  import { resolve } from '$app/paths';
  import { CircleAlert, Trash2 } from '@lucide/svelte';
  import BackLink from '$lib/components/BackLink.svelte';
  import PageHeader from '$lib/components/PageHeader.svelte';
  import { PAGE_KINDS } from '$lib/page-kinds';
  import { Button } from '$lib/ui/button';
  import AdminNotice from './AdminNotice.svelte';
  import type { Failure, Problem } from './save';

  /** One record of an administration section: heading, fields and save, cancel and delete. */
  let {
    title,
    list,
    submit,
    sending,
    failure = null,
    unplaced = [],
    conflict,
    onsubmit,
    ondelete,
    remove,
    children
  }: {
    title: string;
    /** The list this record belongs to. */
    list: { href: string; label: string };
    /** "Uložit zastávku"; left out when nothing can be changed. */
    submit?: string;
    sending: boolean;
    /** Why the last attempt to save failed. */
    failure?: Failure | null;
    /** Problems the server named that belong to no field of this form. */
    unplaced?: Problem[];
    /** What to do when records that depend on this one refuse the change. */
    conflict?: string;
    onsubmit: () => void;
    /** Left out while creating a record. */
    ondelete?: () => void;
    /** "Smazat zastávku" */
    remove?: string;
    children: Snippet;
  } = $props();
</script>

<svelte:head><title>{title}, administrace | TdA</title></svelte:head>

<PageHeader kind={PAGE_KINDS.admin.label} icon={PAGE_KINDS.admin.icon} {title}>
  {#snippet back()}<BackLink href={list.href} label={list.label} />{/snippet}
</PageHeader>
<AdminNotice />

<form
  novalidate
  aria-label={title}
  onsubmit={(event) => {
    event.preventDefault();
    if (submit && !sending) onsubmit();
  }}
>
  {@render children()}

  {#if failure}
    <div class="notice" role="alert">
      <CircleAlert class="size-5" aria-hidden="true" />
      <div>
        {#if failure === 'invalid'}
          <p>
            {unplaced.length
              ? 'Server údaje odmítl:'
              : 'Změny se neuložily. Opravte prosím označená pole.'}
          </p>
          {#if unplaced.length}
            <ul>
              {#each unplaced as { field, message } (field + message)}
                <li>{field === 'body' ? message : `${field}: ${message}`}</li>
              {/each}
            </ul>
          {/if}
        {:else if failure === 'conflict' && conflict}
          <p>{conflict}</p>
        {:else if failure === 'missing'}
          <p>Záznam už neexistuje, někdo ho mezitím smazal.</p>
        {:else if failure === 'login'}
          <p>
            Přihlášení vypršelo. <a href={resolve('/admin/login')} target="_blank"
              >Přihlaste se v nové kartě</a
            > a uložte znovu, vyplněné údaje tu zůstanou.
          </p>
        {:else}
          <p>Server neodpovídá, změny se neuložily. Zkuste to prosím za chvíli znovu.</p>
        {/if}
      </div>
    </div>
  {/if}

  <div class="actions">
    {#if submit}
      <Button type="submit" size="lg" aria-disabled={sending}>
        {sending ? 'Ukládám…' : submit}
      </Button>
    {/if}
    <Button variant="outline" size="lg" href={list.href}>
      {submit ? 'Zrušit' : 'Hotovo'}
    </Button>
    {#if ondelete}
      <Button variant="destructive" size="lg" class="remove" onclick={ondelete}>
        <Trash2 data-icon="inline-start" aria-hidden="true" />{remove}
      </Button>
    {/if}
  </div>
</form>

<style>
  form {
    display: grid;
    gap: 1.5rem;
    padding: 1.5rem;
    border: 1px solid var(--border);
    border-top: 6px solid var(--primary);
    border-radius: var(--radius);
    background: var(--card);
  }
  .notice {
    display: flex;
    gap: 0.625rem;
    padding: 0.75rem 0.875rem;
    border-radius: var(--radius);
    background: color-mix(in oklch, var(--destructive) 10%, transparent);
    color: var(--destructive);
    font-weight: var(--weight-semibold);
    line-height: 1.4;
  }
  .notice :global(svg) {
    flex: none;
  }
  .notice a {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    padding-top: 1.5rem;
    border-top: 1px solid var(--border);
  }
  .actions :global(.remove) {
    margin-left: auto;
  }
  @media (max-width: 639px) {
    form {
      padding: 1rem;
    }
    .actions {
      display: grid;
      padding-top: 1rem;
    }
    .actions :global(.remove) {
      margin: 0.75rem 0 0;
    }
  }
</style>
