<script lang="ts">
  import { resolve } from '$app/paths';
  import { createResource, ResourceError } from '$lib/api/resource.svelte';
  import BackLink from '$lib/components/BackLink.svelte';
  import LoadingState from '$lib/components/LoadingState.svelte';
  import PageState from '$lib/components/PageState.svelte';
  import RouteForm from './RouteForm.svelte';
  import { fetchLine, fetchStops } from './data';
  import { BOUNDS } from './line-input';

  /** A route of a line; without an id a new one, in the direction the address asks for. */
  let { line, id, bound = null }: { line: string; id?: string; bound?: string | null } = $props();

  const record = createResource(
    async (signal) => {
      const [found, stops] = await Promise.all([fetchLine(line, signal), fetchStops(signal)]);
      const route = found.line.routes.find((item) => String(item.id) === id) ?? null;
      if (id !== undefined && !route) throw new ResourceError('missing');
      const trips = found.trips.filter((trip) => trip.route_id === route?.id).length;
      const free = BOUNDS.map((item) => item.bound).filter(
        (item) => !found.line.routes.some((other) => other.bound === item)
      );
      return {
        line: found.line,
        route,
        trips,
        stops,
        start: route?.bound ?? free.find((item) => item === bound) ?? free.at(0) ?? null
      };
    },
    () => `${line}/${id}`
  );
</script>

{#if record.error}
  <BackLink href={resolve('/admin/lines')} label="Všechny linky" />
  {#if record.error === 'missing'}
    <PageState title="Tahle trasa neexistuje" description="Možná ji mezitím někdo smazal." />
  {:else}
    <PageState title="Trasu se nepodařilo načíst" error onretry={record.retry} />
  {/if}
{:else if !record.data}
  <LoadingState label="Načítám trasu" />
{:else if !record.data.start}
  <BackLink
    href={resolve('/admin/(app)/lines/[id]', { id: line })}
    label={`Linka ${record.data.line.number}`}
  />
  <PageState
    title="Linka už má trasu v obou směrech"
    description="Upravte některou z nich, nebo ji nejdřív smažte."
  />
{:else}
  <RouteForm {...record.data} start={record.data.start} onoutdated={record.retry} />
{/if}
