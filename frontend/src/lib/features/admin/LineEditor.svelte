<script lang="ts">
  import { resolve } from '$app/paths';
  import { createResource } from '$lib/api/resource.svelte';
  import BackLink from '$lib/components/BackLink.svelte';
  import LoadingState from '$lib/components/LoadingState.svelte';
  import PageState from '$lib/components/PageState.svelte';
  import LineForm from './LineForm.svelte';
  import LineRoutes from './LineRoutes.svelte';
  import { fetchLine } from './data';

  /** One line with its routes; without an id an empty form. */
  let { id }: { id?: string } = $props();

  const record = createResource(
    async (signal) => (id === undefined ? { line: null, trips: [] } : fetchLine(id, signal)),
    () => id
  );
</script>

{#if record.error}
  <BackLink href={resolve('/admin/lines')} label="Všechny linky" />
  {#if record.error === 'missing'}
    <PageState title="Tahle linka neexistuje" description="Možná ji mezitím někdo smazal." />
  {:else}
    <PageState title="Linku se nepodařilo načíst" error onretry={record.retry} />
  {/if}
{:else if !record.data}
  <LoadingState label="Načítám linku" />
{:else}
  {@const { line, trips } = record.data}
  <LineForm {line} />
  {#if line}<LineRoutes {line} {trips} onchange={record.retry} />{/if}
{/if}
