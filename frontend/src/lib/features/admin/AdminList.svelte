<script lang="ts" generics="T extends { id: number }">
  import { onDestroy, type Snippet } from 'svelte';
  import { CircleCheck, Plus, Search, X } from '@lucide/svelte';
  import type { createResource } from '$lib/api/resource.svelte';
  import LoadingState from '$lib/components/LoadingState.svelte';
  import PageHeader from '$lib/components/PageHeader.svelte';
  import PageState from '$lib/components/PageState.svelte';
  import { normalize } from '$lib/features/stops/filter';
  import { PAGE_KINDS } from '$lib/page-kinds';
  import { Button } from '$lib/ui/button';
  import { announce, currentNotice } from './notice.svelte';

  /** One administration section: heading, search and a table, with its loading and error states. */
  let {
    title,
    searchLabel,
    count,
    empty,
    resource,
    text,
    add,
    head,
    row
  }: {
    title: string;
    searchLabel: string;
    /** "15 zastávek" */
    count: (rows: number) => string;
    /** Shown when the API returns no records at all. */
    empty: string;
    resource: ReturnType<typeof createResource<T[]>>;
    /** What the search looks in. */
    text: (item: T) => string;
    /** The way to a form for a new record. */
    add?: { href: string; label: string };
    head: Snippet;
    row: Snippet<[T]>;
  } = $props();

  /** What the administrator just did, e.g. saved a record from this list. */
  const notice = $derived(currentNotice());
  onDestroy(() => announce(null));

  let query = $state('');
  let field: HTMLInputElement | undefined = $state();
  const all = $derived(resource.data ?? []);
  /** Every word has to match, in any order: "kernel b" finds line B at Kernel Hub. */
  const rows = $derived.by(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    return all.filter((item) => {
      const haystack = normalize(text(item));
      return words.every((word) => haystack.includes(word));
    });
  });

  function clear() {
    query = '';
    field?.focus();
  }
</script>

<svelte:head><title>{title}, administrace | TdA</title></svelte:head>

<div class="heading">
  <PageHeader kind={PAGE_KINDS.admin.label} icon={PAGE_KINDS.admin.icon} {title} />
  {#if add}
    <Button href={add.href}><Plus data-icon="inline-start" aria-hidden="true" />{add.label}</Button>
  {/if}
</div>

{#if notice}
  <p class="notice" role="status">
    <CircleCheck class="size-5" aria-hidden="true" />
    <span class="message">
      <span>{notice.text}</span>
      {#if notice.link}
        <!-- The page that announced it resolved the address. -->
        <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
        <a href={notice.link.href}>{notice.link.label}</a>
      {/if}
    </span>
  </p>
{/if}

{#if resource.error}
  <PageState title={`${title} se nepodařilo načíst`} error onretry={resource.retry} />
{:else if !resource.data}
  <LoadingState label={`Načítám: ${title}`} />
{:else if !all.length}
  <PageState title={empty} />
{:else}
  <div class="tools">
    <label class="search">
      <Search class="size-4" aria-hidden="true" />
      <span class="sr-only">{searchLabel}</span>
      <input
        type="text"
        placeholder={searchLabel}
        autocomplete="off"
        spellcheck="false"
        bind:value={query}
        bind:this={field}
      />
      {#if query}
        <button type="button" onclick={clear} aria-label="Vymazat hledání">
          <X class="size-4" aria-hidden="true" />
        </button>
      {/if}
    </label>
    <p class="count" role="status">
      {rows.length === all.length ? count(all.length) : `${rows.length} z ${all.length}`}
    </p>
  </div>

  {#if rows.length}
    <div class="sheet">
      <table>
        <caption class="sr-only">{title}</caption>
        <thead><tr>{@render head()}</tr></thead>
        <tbody>
          {#each rows as item (item.id)}<tr>{@render row(item)}</tr>{/each}
        </tbody>
      </table>
    </div>
  {:else}
    <PageState title="Hledání nic nenašlo" description="Zkuste kratší nebo jiný výraz." />
  {/if}
{/if}

<style>
  .heading {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    justify-content: space-between;
    gap: 0 1rem;
    margin-bottom: 1.5rem;
  }
  .heading :global(.page-header) {
    margin-bottom: 0;
  }
  .notice {
    display: flex;
    gap: 0.625rem;
    margin-bottom: 1rem;
    padding: 0.625rem 0.875rem;
    border-radius: var(--radius);
    background: color-mix(in oklch, var(--status-ok) 14%, transparent);
    font-weight: var(--weight-semibold);
  }
  .message {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.625rem;
  }
  .notice :global(svg) {
    flex: none;
    margin-top: 0.125rem;
    color: var(--status-ok);
  }
  .notice a {
    color: var(--primary);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1.5rem;
    margin-bottom: 1rem;
  }
  .search {
    position: relative;
    display: flex;
    align-items: center;
    flex: 1 1 12rem;
    max-width: 26rem;
    color: var(--muted-foreground);
  }
  .search :global(> svg) {
    position: absolute;
    left: 0.875rem;
    pointer-events: none;
  }
  .search input {
    width: 100%;
    height: 2.75rem;
    padding: 0 2.75rem 0 2.5rem;
    border: 1px solid var(--input);
    border-radius: var(--radius);
    background: var(--card);
    color: var(--foreground);
    font: inherit;
  }
  .search input::placeholder {
    color: var(--muted-foreground);
    opacity: 1;
  }
  .search input:focus-visible {
    border-color: var(--ring);
    outline: none;
    box-shadow: 0 0 0 3px color-mix(in oklch, var(--ring) 22%, transparent);
  }
  .search button {
    position: absolute;
    right: 0;
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    cursor: pointer;
  }
  .search button:hover {
    color: var(--foreground);
  }
  .search button:focus-visible {
    outline-offset: -4px;
  }
  .count {
    color: var(--muted-foreground);
    font-weight: var(--weight-strong);
  }
  .sheet {
    container-type: inline-size;
    overflow: hidden;
    border: 1px solid var(--border);
    border-top: 6px solid var(--primary);
    border-radius: var(--radius);
    background: var(--card);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    text-align: left;
  }
  .sheet :global(th),
  .sheet :global(td) {
    padding: 0.625rem 1rem;
    vertical-align: middle;
  }
  .sheet :global(thead th) {
    padding-block: 0.75rem;
    border-bottom: 1px solid var(--border);
    color: var(--muted-foreground);
    font-size: var(--fs-sm);
    font-weight: var(--weight-strong);
    white-space: nowrap;
  }
  .sheet :global(tbody th) {
    font-weight: var(--weight-strong);
  }
  tbody tr + tr {
    border-top: 1px solid var(--border);
  }
  tbody tr {
    transition: background-color var(--motion-fast) var(--ease-out);
  }
  tbody tr:hover {
    background: var(--muted);
  }
  .sheet :global(tbody a) {
    color: var(--primary);
    text-underline-offset: 3px;
  }
  .sheet :global(tbody a:hover) {
    text-decoration: underline;
  }
  @media (max-width: 639px) {
    .sheet :global(th),
    .sheet :global(td) {
      padding-inline: 0.75rem;
    }
    /* Details that do not fit a phone are one tap away on the record's own page. */
    .sheet :global(.wide) {
      display: none;
    }
  }
</style>
