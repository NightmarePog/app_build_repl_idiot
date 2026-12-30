<script lang="ts">
  import { resolve } from '$app/paths';
  import { createResource, ResourceError } from '$lib/api/resource.svelte';
  import BackLink from '$lib/components/BackLink.svelte';
  import LoadingState from '$lib/components/LoadingState.svelte';
  import PageState from '$lib/components/PageState.svelte';
  import StopForm from './StopForm.svelte';
  import { fetchStopsWithLines } from './data';

  /** Loads what the stop form needs; without an id it opens empty. */
  let { id }: { id?: string } = $props();

  const form = createResource(
    async (signal) => {
      const stops = await fetchStopsWithLines(signal);
      const stop = id === undefined ? null : stops.find((item) => String(item.id) === id);
      if (stop === undefined) throw new ResourceError('missing');
      return { stop, others: stops.filter((item) => item !== stop) };
    },
    () => id
  );
</script>

{#if form.error}
  <BackLink href={resolve('/admin/stops')} label="Všechny zastávky" />
  {#if form.error === 'missing'}
    <PageState title="Tahle zastávka neexistuje" description="Možná ji mezitím někdo smazal." />
  {:else}
    <PageState title="Zastávku se nepodařilo načíst" error onretry={form.retry} />
  {/if}
{:else if !form.data}
  <LoadingState label="Načítám zastávku" />
{:else}
  <StopForm {...form.data} />
{/if}
