<script lang="ts">
  import { deleteTrip, type TripSummary } from '$lib/api/generated';
  import DeleteRecord from './DeleteRecord.svelte';

  /** Asks before deleting a trip with its timetable. */
  let {
    trip,
    onclose,
    ondeleted
  }: {
    trip: Pick<TripSummary, 'id' | 'line' | 'departure_time' | 'origin' | 'destination'>;
    onclose: () => void;
    ondeleted: () => void;
  } = $props();
</script>

<DeleteRecord
  title={`Smazat spoj s odjezdem ${trip.departure_time}?`}
  kept="Spoj zůstal"
  call={(signal) => deleteTrip({ path: { tripId: trip.id }, signal })}
  refusedTitle="Spoj nejde smazat"
  {onclose}
  {ondeleted}
>
  <p>
    Linka {trip.line.number} z {trip.origin.name} do {trip.destination.name}. Smaže se celý jízdní
    řád spoje a cestující ho přestanou vidět v odjezdech. Vrátit to nejde.
  </p>
  {#snippet refused()}<p>Zkuste to prosím za chvíli znovu.</p>{/snippet}
</DeleteRecord>
