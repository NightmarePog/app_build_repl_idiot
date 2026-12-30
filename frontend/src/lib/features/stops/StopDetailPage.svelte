<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { getStop } from '$lib/api/generated';
  import { createResource, ResourceError, unwrap } from '$lib/api/resource.svelte';
  import StopDetails from './StopDetails.svelte';
  import PageState from '$lib/components/PageState.svelte';
  import LoadingState from '$lib/components/LoadingState.svelte';
  import BackLink from '$lib/components/BackLink.svelte';
  import { rememberStop, selectedStop } from './selected-stop';

  let { id }: { id: string } = $props();

  const resource = createResource(
    async (signal) => {
      const stopId = Number(id);
      if (!Number.isSafeInteger(stopId) || stopId < 1) throw new ResourceError('missing');
      const stop = await unwrap(getStop({ path: { id: stopId }, signal }));
      rememberStop(stop);
      return stop;
    },
    () => id,
    { live: true }
  );
  /** Known from the list or the last visit until the stop itself arrives. */
  const stop = $derived(resource.data ?? selectedStop(Number(id)));
  const failure = $derived(resource.error);
</script>

<svelte:head>
  <title>{stop?.name ?? 'Detail zastávky'} · TdA</title>
</svelte:head>

<BackLink href={`${resolve('/stops')}${page.url.search}`} label="Všechny zastávky" />

{#if failure}
  <PageState
    kind="Zastávka"
    title={failure === 'missing' ? 'Zastávka nebyla nalezena' : 'Zastávku se nepodařilo načíst'}
    headingLevel={1}
    error
    onretry={failure === 'unavailable' ? resource.retry : undefined}
  />
{:else if stop}
  <StopDetails {stop} />
{:else}
  <LoadingState label="Načítáme detail zastávky…" detail />
{/if}
