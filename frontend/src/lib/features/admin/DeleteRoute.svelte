<script lang="ts">
  import { resolve } from '$app/paths';
  import { deleteRoute, type LineRoute } from '$lib/api/generated';
  import { withQuery } from '$lib/links';
  import { czechCount } from '$lib/plural';
  import DeleteRecord from './DeleteRecord.svelte';

  /** Asks before deleting a route; one with trips stays, and the dialog says what to do first. */
  let {
    route,
    trips,
    onclose,
    ondeleted
  }: {
    route: LineRoute;
    /** How many trips run on it, as far as this page knows. */
    trips: number;
    onclose: () => void;
    ondeleted: () => void;
  } = $props();
</script>

<DeleteRecord
  title={`Smazat trasu směr ${route.direction}?`}
  kept="Trasa zůstala"
  call={(signal) => deleteRoute({ path: { id: route.id }, signal })}
  refusedTitle="Trasu nejde smazat"
  {onclose}
  {ondeleted}
>
  <p>
    Smazání nejde vrátit zpět. Pokud po trase jezdí spoje, musíte je smazat nejdřív. Zastávky
    zůstanou.
  </p>
  {#snippet refused()}
    <p>
      Po trase směr {route.direction}
      {trips ? `jezdí ${czechCount(trips, 'spoj', 'spoje', 'spojů')}` : 'ještě jezdí spoje'}. Smažte
      je v části <a href={withQuery(resolve('/admin/trips'), { trasa: route.id })}>Spoje</a>, potom
      půjde smazat i trasa.
    </p>
  {/snippet}
</DeleteRecord>

<style>
  a {
    color: var(--primary);
    font-weight: var(--weight-strong);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
