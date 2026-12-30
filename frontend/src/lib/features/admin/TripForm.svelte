<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import {
    createTrip,
    updateTrip,
    type LineDetail,
    type LineRoute,
    type TripDetail,
    type TripSummary
  } from '$lib/api/generated';
  import { clock, duration, minutesOf } from '$lib/features/timetable/time';
  import { withQuery } from '$lib/links';
  import AdminForm from './AdminForm.svelte';
  import DeleteTrip from './DeleteTrip.svelte';
  import Field from './Field.svelte';
  import TripTimes from './TripTimes.svelte';
  import { fetchTrip } from './data';
  import { boundLabel } from './line-input';
  import { announce } from './notice.svelte';
  import { save, type Failure, type Problem } from './save';
  import {
    hasErrors,
    readTimes,
    timeOf,
    timesFrom,
    usualPattern,
    USUAL_HOP,
    type Minutes,
    type TimeErrors,
    type Times
  } from './trip-times';

  type Route = LineRoute & { line: LineDetail };

  /** Creates a trip, or edits the given one. */
  let {
    routes,
    trips,
    trip,
    start,
    scoped
  }: {
    /** Every route there is. */
    routes: Route[];
    /** Every trip there is; a new one takes its travel times from another on the same route. */
    trips: TripSummary[];
    trip: TripDetail | null;
    /** The route to begin with. */
    start: Route | null;
    /** Whether the list was showing only the trips of this route. */
    scoped: boolean;
  } = $props();

  const minutesIn = (detail: TripDetail): Minutes[] =>
    detail.stops.map((stop) => ({
      arrival: minutesOf(stop.arrival_time, stop.arrival_day_offset),
      departure: minutesOf(stop.departure_time, stop.departure_day_offset)
    }));

  // The form keeps what was chosen; the page creates a new one for another trip.
  // svelte-ignore state_referenced_locally
  let routeId = $state(start?.id ?? routes[0].id);
  /** Travel times the first departure is combined with. */
  // svelte-ignore state_referenced_locally
  let pattern = $state.raw<Minutes[]>(trip ? minutesIn(trip) : []);
  // svelte-ignore state_referenced_locally
  let times = $state<Times[]>(trip ? timesFrom(pattern, pattern[0].departure) : []);
  /** The trip the travel times come from; null for the usual minutes between stops. */
  let model = $state<number | null>(null);
  let together = $state(true);
  let sending = $state(false);
  let deleting = $state(false);
  let failure = $state<Failure | null>(null);
  let refused = $state.raw<Problem[]>([]);
  let routeError = $state<string>();
  let errors = $state.raw<TimeErrors>([]);

  const route = $derived(routes.find((item) => item.id === routeId)!);
  const others = $derived(
    trips.filter((other) => other.route_id === routeId && other.id !== trip?.id)
  );
  const read = $derived(readTimes(times));
  const complete = $derived(times.length > 0 && !hasErrors(read.errors));
  /** Whether the first departure sets the other stops too; it always does while they are empty. */
  const fills = $derived(together || times.slice(1).every((row) => !row.arrival && !row.departure));
  const unplaced = $derived(refused.filter((item) => !placeOf(item) && item.field !== 'route_id'));
  const LIST = resolve('/admin/trips');
  const back = $derived(withQuery(LIST, { trasa: scoped ? String(routeId) : null }));

  onMount(async () => {
    if (trip) return;
    await useRoute();
    await tick();
    // The route is chosen already; on a touch screen the keyboard would cover the form.
    if (scoped && matchMedia('(pointer: fine)').matches)
      document.getElementById('trip-departure-1')?.focus();
  });

  /** Fills the stops of the chosen route, timed like the first trip that already runs there. */
  async function useRoute() {
    const own = trip?.route_id === routeId ? trip.id : undefined;
    await useModel(own ?? untrack(() => others.at(0)?.id ?? null));
  }

  async function useModel(id: number | null) {
    model = id;
    const wanted = routeId;
    const typed = times[0]?.departure ?? '';
    // Only the first departure outlives another route; the others need its travel times.
    times = times.slice(0, 1);
    errors = [];
    failure = null;
    routeError = undefined;
    const blank = usualPattern(route.stops.length);
    const found = id === null ? null : await modelTimes(id);
    if (routeId !== wanted || model !== id) return;
    if (id !== null && !found) model = null;
    pattern = found?.length === blank.length ? found : blank;
    const at = timeOf(typed);
    times = at
      ? timesFrom(pattern, minutesOf(at))
      : pattern.map((_, index) => ({ arrival: index ? '' : typed, departure: index ? '' : typed }));
  }

  async function modelTimes(id: number) {
    try {
      return minutesIn(await fetchTrip(String(id), AbortSignal.timeout(10_000)));
    } catch {
      return null;
    }
  }

  function edit(index: number, side: keyof Times, value: string) {
    const row = times[index];
    const at = timeOf(value);
    const end = index === 0 ? 'departure' : index === times.length - 1 ? 'arrival' : null;
    // A bus seldom stands at the ends of its route: one time there is both, until they differ.
    const both = side === end && row.arrival === row.departure;
    if (index === 0 && side === 'departure' && at && fills) {
      times = timesFrom(pattern, minutesOf(at));
      times[0].departure = value;
      if (both) times[0].arrival = value;
    } else {
      row[side] = value;
      if (both) row.arrival = row.departure = value;
      // What was corrected by hand is what the next shift moves.
      const now = readTimes(times);
      if (!hasErrors(now.errors)) pattern = now.minutes;
    }
    if (hasErrors(errors)) errors = keep(errors, readTimes(times).errors);
    if (failure === 'invalid' && !hasErrors(errors) && !routeError) failure = null;
  }

  /** Tidies a finished time; an arrival typed before anything else is the start of the trip. */
  function leave(index: number, side: keyof Times) {
    const typed = times[index]?.[side] ?? '';
    const time = timeOf(typed);
    if (!time) return;
    if (time !== typed) edit(index, side, time);
    if (index === 0 && !times[0].departure) edit(0, 'departure', time);
  }

  /** Corrected fields stop complaining at once; new complaints wait for the next save. */
  const keep = (shown: TimeErrors, now: TimeErrors): TimeErrors =>
    now.map((row, index) => ({
      arrival: shown[index]?.arrival && row.arrival,
      departure: shown[index]?.departure && row.departure
    }));

  /** "stops[3].arrival_time" is the arrival at the third stop. */
  function placeOf({ field }: Problem) {
    const [, order, side] = /^stops\[(\d+)]\.(arrival|departure)_/.exec(field) ?? [];
    return order ? { index: Number(order) - 1, side: side as keyof Times } : null;
  }

  async function submit() {
    if (times.length !== route.stops.length) return;
    refused = [];
    routeError = undefined;
    errors = read.errors;
    failure = complete ? null : 'invalid';
    if (failure) return showFirst();
    sending = true;
    const day = (at: number) => Math.floor(at / 1440);
    const body = {
      route_id: routeId,
      stops: read.minutes.map(({ arrival, departure }, index) => ({
        stop_id: route.stops[index].id,
        arrival_time: clock(arrival),
        arrival_day_offset: day(arrival),
        departure_time: clock(departure),
        departure_day_offset: day(departure)
      }))
    };
    const result = await save<TripDetail>((signal) =>
      trip ? updateTrip({ path: { tripId: trip.id }, body, signal }) : createTrip({ body, signal })
    );
    sending = false;
    if (result.kind === 'done') {
      const { id, departure_time, line } = result.data;
      announce(LIST, {
        text: `Spoj linky ${line.number} s odjezdem ${departure_time} je uložený.`,
        link: {
          href: resolve('/(map)/trips/[id]', { id: String(id) }),
          label: 'Zobrazit pro cestující'
        }
      });
      await goto(back);
      return;
    }
    if (result.kind === 'invalid') {
      refused = result.problems;
      const named: TimeErrors = times.map(() => ({}));
      for (const item of refused) {
        const place = placeOf(item);
        if (place && named[place.index]) named[place.index][place.side] = item.message;
        else if (item.field === 'route_id') routeError = item.message;
      }
      errors = named;
    }
    failure = result.kind;
    showFirst();
  }

  async function showFirst() {
    await tick();
    document.querySelector<HTMLElement>('form [aria-invalid="true"]')?.focus();
  }
</script>

<AdminForm
  title={trip ? `Spoj linky ${trip.line.number}, odjezd ${trip.departure_time}` : 'Nový spoj'}
  list={{ href: back, label: scoped ? `Spoje linky ${route.line.number}` : 'Všechny spoje' }}
  submit="Uložit spoj"
  remove="Smazat spoj"
  {sending}
  {failure}
  {unplaced}
  onsubmit={submit}
  ondelete={trip ? () => (deleting = true) : undefined}
>
  <div class="columns">
    <div class="choices">
      <Field id="trip-route" label="Trasa" error={routeError}>
        {#snippet control(attributes)}
          <select {...attributes} bind:value={routeId} onchange={useRoute}>
            {#each routes as item (item.id)}
              <option value={item.id}
                >{item.line.number}
                {boundLabel(item.bound).toLowerCase()}, směr {item.direction}</option
              >
            {/each}
          </select>
        {/snippet}
      </Field>
      {#if !trip && others.length}
        <Field id="trip-model" label="Převzít jízdní doby ze spoje">
          {#snippet control(attributes)}
            <select
              {...attributes}
              value={model ?? ''}
              onchange={(event) => useModel(Number(event.currentTarget.value) || null)}
            >
              {#each others as other (other.id)}
                <option value={other.id}>odjezd {other.departure_time}</option>
              {/each}
              <option value="">žádného, všude {USUAL_HOP} minuty</option>
            </select>
          {/snippet}
        </Field>
      {:else if !trip}
        <p class="note">
          Po téhle trase zatím nic nejezdí, proto mezi zastávkami předvyplníme {USUAL_HOP} minuty. Upravte
          je podle skutečnosti.
        </p>
      {/if}
      <label class="together">
        <input type="checkbox" bind:checked={together} />
        <span>S prvním odjezdem posunout i ostatní zastávky</span>
      </label>
      {#if complete}
        {@const end = read.minutes.at(-1)!.arrival}
        <p class="note" role="status">
          Jízda trvá {duration(end - read.minutes[0].departure)}, příjezd na konečnou {clock(
            end
          )}{end >= 1440 ? ' další den' : ''}.
        </p>
      {/if}
    </div>
    <TripTimes
      stops={route.stops}
      color={route.line.color}
      {times}
      minutes={read.minutes}
      {errors}
      hint={trip || !fills
        ? 'Časy můžete psát i bez dvojtečky, třeba 730.'
        : 'Stačí zadat první odjezd, třeba 730. Ostatní časy se dopočítají a můžete je upravit.'}
      onedit={edit}
      onleave={leave}
    />
  </div>
</AdminForm>

{#if deleting && trip}
  <DeleteTrip
    {trip}
    onclose={() => (deleting = false)}
    ondeleted={() => {
      announce(LIST, {
        text: `Spoj linky ${trip.line.number} s odjezdem ${trip.departure_time} je smazaný.`
      });
      void goto(back, { replaceState: true });
    }}
  />
{/if}

<style>
  .columns {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    gap: 1.5rem 2rem;
  }
  .choices {
    display: grid;
    align-content: start;
    gap: 1.25rem;
    min-width: 0;
  }
  .note {
    color: var(--muted-foreground);
    line-height: 1.5;
  }
  .together {
    display: flex;
    gap: 0.625rem;
    font-weight: var(--weight-strong);
    line-height: 1.4;
    cursor: pointer;
  }
  .together input {
    flex: none;
    width: 1.25rem;
    height: 1.25rem;
    accent-color: var(--primary);
  }
</style>
