<script lang="ts">
  import { tick } from 'svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { ArrowDownUp, CircleAlert, Lock } from '@lucide/svelte';
  import {
    createRoute,
    updateRoute,
    type LineDetail,
    type LineRoute,
    type Route,
    type Stop
  } from '$lib/api/generated';
  import { mapPosition } from '$lib/features/network/place';
  import { streetPath } from '$lib/features/network/street-path';
  import TransitMap from '$lib/features/network/TransitMap.svelte';
  import { lineDirectionHref, withQuery } from '$lib/links';
  import { czechCount } from '$lib/plural';
  import { Button } from '$lib/ui/button';
  import AdminForm from './AdminForm.svelte';
  import DeleteRoute from './DeleteRoute.svelte';
  import RouteStops from './RouteStops.svelte';
  import StopOrder from './StopOrder.svelte';
  import { BOUNDS } from './line-input';
  import { announce } from './notice.svelte';
  import { save, type Failure, type Problem } from './save';

  /** Creates a route of the line, or edits the given one. */
  let {
    line,
    route,
    trips,
    stops,
    start,
    onoutdated
  }: {
    line: LineDetail;
    route: LineRoute | null;
    /** How many trips run on the route; with any, its stops cannot change. */
    trips: number;
    /** Every stop there is. */
    stops: Stop[];
    start: LineRoute['bound'];
    /** The route got trips while it was edited: load it again. */
    onoutdated: () => void;
  } = $props();

  const BACK = $derived(resolve('/admin/(app)/lines/[id]', { id: String(line.id) }));
  const TOO_SHORT = 'Trasa musí mít aspoň dvě zastávky.';

  // The form keeps what was chosen; the page creates a new one for another route.
  // svelte-ignore state_referenced_locally
  let bound = $state(start);
  // svelte-ignore state_referenced_locally
  let order = $state.raw(route?.stops.map((stop) => stop.id) ?? []);
  let stopOrder: StopOrder | undefined = $state();
  let sending = $state(false);
  let deleting = $state(false);
  let failure = $state<Failure | null>(null);
  let refused = $state.raw<Problem[]>([]);
  let errors = $state<{ direction?: string; stop_ids?: string }>({});

  const opposite = $derived(line.routes.find((other) => other.id !== route?.id));
  /** Stops locked by trips and the other direction taken: there is nothing left to change. */
  const fixed = $derived(trips > 0 && !!opposite);
  const byId = $derived(new Map(stops.map((stop) => [stop.id, stop])));
  const chosen = $derived(order.flatMap((id) => byId.get(id) ?? []));
  const unplaced = $derived(
    refused.filter(({ field }) => field !== 'direction' && field !== 'stop_ids')
  );

  const path = $derived(
    streetPath(chosen.map((stop) => mapPosition(stop.x, stop.y)).filter((at) => at !== null))
  );
  /** Both ends are named on the map. */
  const ends = $derived<Record<number, 'board' | 'alight'>>(
    order.length > 1 ? { [order[0]]: 'board', [order[order.length - 1]]: 'alight' } : {}
  );
  /** The map opens on the whole route and then stays where the administrator moves it. */
  // svelte-ignore state_referenced_locally
  const opened = path.length > 1 ? path : null;

  function reorder(next: number[]) {
    order = next;
    if (errors.stop_ids) errors.stop_ids = next.length < 2 ? TOO_SHORT : undefined;
    if (failure === 'invalid' && !errors.direction && !errors.stop_ids) failure = null;
  }

  async function submit() {
    refused = [];
    const settled = stopOrder?.settle() ?? true;
    errors = {};
    if (!settled) errors.stop_ids = 'Vyberte zastávku ze seznamu, nebo rozepsaný text smažte.';
    else if (order.length < 2) errors.stop_ids = TOO_SHORT;
    failure = errors.stop_ids ? 'invalid' : null;
    if (failure) return showFirst();
    sending = true;
    const body = { line_id: line.id, direction: bound, stop_ids: order };
    const result = await save<Route>((signal) =>
      route ? updateRoute({ path: { id: route.id }, body, signal }) : createRoute({ body, signal })
    );
    sending = false;
    if (result.kind === 'done') {
      announce(BACK, {
        text: `Trasa směr ${result.data.stops.at(-1)?.stop.name} je uložená.`,
        link: { href: lineDirectionHref(line.id, bound), label: 'Zobrazit pro cestující' }
      });
      await goto(BACK);
      return;
    }
    if (result.kind === 'invalid') {
      refused = result.problems;
      errors = Object.fromEntries(refused.map(({ field, message }) => [field, message]));
    }
    if (result.kind === 'conflict') {
      // Trips were added meanwhile: show the route as it is, now with its stops locked.
      order = route?.stops.map((stop) => stop.id) ?? [];
      onoutdated();
    }
    failure = result.kind;
    showFirst();
  }

  async function showFirst() {
    await tick();
    if (errors.direction) document.getElementById(`route-${bound}`)?.focus();
    else if (errors.stop_ids) document.getElementById('route-add')?.focus();
  }
</script>

{#snippet problem(id: string, text: string | undefined)}
  {#if text}
    <p class="error" {id}><CircleAlert class="size-4" aria-hidden="true" />{text}</p>
  {/if}
{/snippet}

<AdminForm
  title={route ? `Trasa linky ${line.number}` : `Nová trasa linky ${line.number}`}
  list={{ href: BACK, label: `Linka ${line.number}` }}
  submit={fixed ? undefined : 'Uložit trasu'}
  remove="Smazat trasu"
  conflict="Po trase mezitím začaly jezdit spoje, takže její zastávky už změnit nejde. Nejdřív smažte její spoje."
  {sending}
  {failure}
  {unplaced}
  onsubmit={submit}
  ondelete={route ? () => (deleting = true) : undefined}
>
  {#if trips}
    <div class="locked" id="route-locked">
      <Lock class="size-5" aria-hidden="true" />
      <p>
        <strong>Zastávky a jejich pořadí zatím nejde změnit.</strong>
        Po trase jezdí {czechCount(trips, 'spoj', 'spoje', 'spojů')} a jízdní řády by přestaly platit.
        Nejdřív smažte
        <a href={withQuery(resolve('/admin/trips'), { trasa: route?.id })}>spoje této trasy</a>.
      </p>
    </div>
  {/if}

  <div class="columns">
    <div class="column">
      <fieldset
        aria-describedby={errors.direction ? 'route-direction-error' : undefined}
        class="directions"
      >
        <legend>Směr</legend>
        {#each BOUNDS as { bound: value, label, hint } (value)}
          {@const taken = opposite?.bound === value}
          <label class:taken>
            <input
              type="radio"
              name="direction"
              id={`route-${value}`}
              {value}
              bind:group={bound}
              disabled={taken}
              onchange={() => (errors.direction = undefined)}
            />
            <span>
              <strong>{label}</strong>
              <span>{taken ? `Už má trasu směr ${opposite?.direction}` : hint}</span>
            </span>
          </label>
        {/each}
        {@render problem('route-direction-error', errors.direction)}
      </fieldset>

      <section aria-labelledby="route-stops-heading">
        <h2 id="route-stops-heading">
          Zastávky <span>{czechCount(order.length, 'zastávka', 'zastávky', 'zastávek')}</span>
        </h2>
        {#if trips}
          <RouteStops stops={route?.stops ?? []} color={line.color} />
        {:else}
          <StopOrder
            bind:this={stopOrder}
            stops={chosen}
            others={stops.filter((stop) => !order.includes(stop.id))}
            color={line.color}
            error={errors.stop_ids}
            onchange={reorder}
          />
          {#if !order.length && opposite}
            <Button
              variant="outline"
              class="justify-self-start"
              onclick={() => reorder(opposite.stops.map((stop) => stop.id).toReversed())}
            >
              <ArrowDownUp data-icon="inline-start" aria-hidden="true" />Převzít opačný směr
            </Button>
          {/if}
        {/if}
      </section>
    </div>

    <div class="map">
      <TransitMap
        compact
        label="Mapa trasy"
        stops={stops.filter((stop) => mapPosition(stop.x, stop.y))}
        focusLines={[]}
        focusStops={order}
        marks={ends}
        legend={false}
        paths={[{ coords: path, color: line.color }]}
        fit={opened}
        onselect={(stop) => {
          if (!trips && !order.includes(stop.id)) reorder([...order, stop.id]);
        }}
      />
      {#if !trips}
        <p>Zastávka vybraná na mapě se přidá na konec trasy.</p>
      {/if}
    </div>
  </div>
</AdminForm>

{#if deleting && route}
  <DeleteRoute
    {route}
    {trips}
    onclose={() => (deleting = false)}
    ondeleted={() => {
      announce(BACK, { text: `Trasa směr ${route.direction} je smazaná.` });
      void goto(BACK, { replaceState: true });
    }}
  />
{/if}

<style>
  .locked {
    display: flex;
    gap: 0.75rem;
    padding: 0.875rem 1rem;
    border: 1px solid color-mix(in oklch, var(--primary) 45%, transparent);
    border-radius: var(--radius);
    background: color-mix(in oklch, var(--primary) 10%, transparent);
    line-height: 1.5;
  }
  .locked :global(svg) {
    flex: none;
    margin-top: 0.125rem;
  }
  .locked strong {
    display: block;
  }
  a {
    color: var(--primary);
    font-weight: var(--weight-strong);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .columns {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    gap: 1.5rem 2rem;
  }
  .column {
    display: grid;
    align-content: start;
    gap: 1.5rem;
    min-width: 0;
  }
  legend,
  h2 {
    margin-bottom: 0.5rem;
    font-size: var(--fs-base);
    font-weight: var(--weight-strong);
  }
  h2 {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.75rem;
  }
  h2 span,
  label span span,
  .map p {
    color: var(--muted-foreground);
    font-size: var(--fs-sm);
    font-weight: 500;
  }
  .directions {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
    gap: 0.75rem;
    min-width: 0;
  }
  label {
    display: flex;
    gap: 0.625rem;
    padding: 0.75rem 0.875rem;
    border: 1px solid var(--input);
    border-radius: var(--radius);
    background: var(--background);
    line-height: 1.35;
    cursor: pointer;
  }
  label > span {
    display: grid;
    align-content: start;
  }
  label:has(input:checked) {
    border-color: var(--primary);
    box-shadow: inset 0 0 0 1px var(--primary);
  }
  label:has(input:focus-visible) {
    outline: 2px solid var(--ring);
    outline-offset: 2px;
  }
  label.taken {
    border-style: dashed;
    border-color: var(--border);
    background: none;
    color: var(--muted-foreground);
    cursor: not-allowed;
  }
  input {
    flex: none;
    width: 1.125rem;
    height: 1.125rem;
    margin-top: 0.125rem;
    accent-color: var(--primary);
    outline: none;
  }
  section {
    display: grid;
    gap: 0.75rem;
  }
  h2 {
    margin-bottom: 0;
  }
  .error {
    grid-column: 1 / -1;
    display: flex;
    gap: 0.375rem;
    color: var(--destructive);
    font-size: var(--fs-sm);
    font-weight: var(--weight-semibold);
  }
  .error :global(svg) {
    flex: none;
    margin-top: 0.1em;
  }
  .map {
    --map-ratio: 1;
    display: grid;
    align-content: start;
    gap: 0.5rem;
    min-width: 0;
  }
  .map :global(.transit-map) {
    height: auto;
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: var(--radius);
  }
</style>
