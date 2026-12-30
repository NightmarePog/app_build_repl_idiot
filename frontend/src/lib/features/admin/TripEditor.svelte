<script lang="ts">
  import { resolve } from '$app/paths';
  import { createResource, ResourceError } from '$lib/api/resource.svelte';
  import BackLink from '$lib/components/BackLink.svelte';
  import LoadingState from '$lib/components/LoadingState.svelte';
  import PageState from '$lib/components/PageState.svelte';
  import TripForm from './TripForm.svelte';
  import { fetchLines, fetchTrip, fetchTrips } from './data';

  /** One trip with its timetable, or a new one; `route` is the one the list was showing. */
  let { id, route = null }: { id?: string; route?: string | null } = $props();

  const record = createResource(
    async (signal) => {
      const [lines, trips, trip] = await Promise.all([
        fetchLines(signal),
        fetchTrips(signal),
        id === undefined ? null : fetchTrip(id, signal)
      ]);
      const routes = lines.flatMap((line) => line.routes.map((item) => ({ ...item, line })));
      const start = routes.find((item) =>
        trip ? item.id === trip.route_id : String(item.id) === route
      );
      if (trip && !start) throw new ResourceError('unavailable');
      return { routes, trips, trip, start: start ?? null };
    },
    () => id
  );
</script>

{#if record.error}
  <BackLink href={resolve('/admin/trips')} label="Všechny spoje" />
  {#if record.error === 'missing'}
    <PageState title="Tenhle spoj neexistuje" description="Možná ho mezitím někdo smazal." />
  {:else}
    <PageState title="Spoj se nepodařilo načíst" error onretry={record.retry} />
  {/if}
{:else if !record.data}
  <LoadingState label="Načítám spoj" />
{:else if !record.data.routes.length}
  <BackLink href={resolve('/admin/trips')} label="Všechny spoje" />
  <PageState
    title="Spoj zatím nemá kudy jet"
    description="Nejdřív přidejte některé lince trasu se zastávkami."
    href={resolve('/admin/lines')}
    linkLabel="Přejít na linky"
  />
{:else}
  <TripForm {...record.data} scoped={route !== null && record.data.start !== null} />
{/if}
