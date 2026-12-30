<script lang="ts">
  import { tick } from 'svelte';
  import { flip } from 'svelte/animate';
  import { ChevronDown, ChevronUp, CircleAlert, GripVertical, X } from '@lucide/svelte';
  import type { Stop } from '$lib/api/generated';
  import { isPale } from '$lib/features/lines/line-style';
  import { fold } from '$lib/features/planner/planner';
  import StopPicker from '$lib/features/planner/StopPicker.svelte';
  import { motionMs } from '$lib/motion';

  /** The stops of a route in travel order: dragged or moved by buttons, added by name. */
  let {
    stops,
    others,
    color,
    error,
    onchange
  }: {
    stops: Stop[];
    /** Stops that are not on the route yet. */
    others: Stop[];
    color: string;
    error?: string;
    /** Gets the IDs in their new order. */
    onchange: (order: number[]) => void;
  } = $props();

  const order = $derived(stops.map((stop) => stop.id));
  let picked = $state<number | null>(null);
  let dragged = $state<number | null>(null);
  let picker: StopPicker | undefined = $state();
  let list: HTMLOListElement | undefined = $state();
  /** Read out after each change. */
  let said = $state('');

  function place(id: number, to: number) {
    const next = order.filter((other) => other !== id);
    next.splice(to, 0, id);
    onchange(next);
    const name = stops.find((stop) => stop.id === id)?.name;
    said = `${name} je teď ${to + 1}. zastávka z ${next.length}.`;
  }

  /** Moving a row in the page takes the focus from its button, so it is given back. */
  async function step(id: number, by: -1 | 1) {
    const to = order.indexOf(id) + by;
    if (to < 0 || to >= order.length) return;
    place(id, to);
    await tick();
    document.getElementById(`stop-${id}-${by < 0 ? 'up' : 'down'}`)?.focus();
  }

  async function remove(id: number) {
    const index = order.indexOf(id);
    said = `${stops[index].name} už na trase není.`;
    onchange(order.filter((other) => other !== id));
    await tick();
    const neighbour = order[Math.min(index, order.length - 1)];
    document.getElementById(neighbour ? `stop-${neighbour}-remove` : 'route-add')?.focus();
  }

  function add() {
    if (picked === null) return;
    const name = others.find((stop) => stop.id === picked)?.name;
    onchange([...order, picked]);
    said = `${name} je teď poslední zastávka.`;
    picked = null;
  }

  /** Adds a stop that is typed but not picked yet; false when the text is no stop. */
  export const settle = () => picker?.commit() ?? true;

  function noneLeft(typed: string) {
    const used = stops.find((stop) => fold(stop.name).includes(fold(typed)));
    return used ? `${used.name} už na trase je` : `Žádná zastávka neodpovídá „${typed}“`;
  }

  /** The dragged row changes places with a neighbour once the pointer passes its middle. */
  function drag(event: PointerEvent) {
    if (dragged === null || !list) return;
    const at = order.indexOf(dragged);
    const middle = (index: number) => {
      const box = list!.children[index]?.getBoundingClientRect();
      return box && box.top + box.height / 2;
    };
    const [above, below] = [middle(at - 1), middle(at + 1)];
    if (above !== undefined && event.clientY < above) place(dragged, at - 1);
    else if (below !== undefined && event.clientY > below) place(dragged, at + 1);
  }
</script>

<svelte:window
  onpointermove={drag}
  onpointerup={() => (dragged = null)}
  onpointercancel={() => (dragged = null)}
/>

{#if !stops.length}
  <p class="empty">
    Zatím tu žádná není. Najděte první zastávku podle názvu, nebo ji vyberte na mapě.
  </p>
{:else}
  <ol
    bind:this={list}
    class:line-cased={isPale(color)}
    style:--line={color}
    class:dragging={dragged !== null}
  >
    {#each stops as stop, index (stop.id)}
      <li
        class:dragged={dragged === stop.id}
        animate:flip={{ duration: dragged === null ? motionMs(180) : 0 }}
      >
        <!-- Only for the pointer; the buttons do the same for everybody. -->
        <span
          class="grip"
          aria-hidden="true"
          onpointerdown={(event) => {
            if (event.button) return;
            event.preventDefault();
            dragged = stop.id;
          }}><GripVertical class="size-5" /></span
        >
        <span class="number" aria-hidden="true">{index + 1}</span>
        <span class="name">{stop.name}</span>
        <span class="buttons">
          <button
            type="button"
            id={`stop-${stop.id}-up`}
            aria-label={`Posunout ${stop.name} dopředu`}
            title="Posunout dopředu"
            aria-disabled={index === 0}
            onclick={() => step(stop.id, -1)}
            ><ChevronUp class="size-5" aria-hidden="true" /></button
          >
          <button
            type="button"
            id={`stop-${stop.id}-down`}
            aria-label={`Posunout ${stop.name} dozadu`}
            title="Posunout dozadu"
            aria-disabled={index === stops.length - 1}
            onclick={() => step(stop.id, 1)}
            ><ChevronDown class="size-5" aria-hidden="true" /></button
          >
          <button
            type="button"
            id={`stop-${stop.id}-remove`}
            aria-label={`Odebrat ${stop.name} z trasy`}
            title="Odebrat z trasy"
            onclick={() => remove(stop.id)}><X class="size-5" aria-hidden="true" /></button
          >
        </span>
      </li>
    {/each}
  </ol>
{/if}
<div class="add">
  <StopPicker
    bind:this={picker}
    id="route-add"
    name="stop"
    label="Přidat zastávku"
    placeholder="Začněte psát název"
    stops={others}
    bind:value={picked}
    none={noneLeft}
    onpick={add}
  />
  {#if error}
    <p class="error" role="alert"><CircleAlert class="size-4" aria-hidden="true" />{error}</p>
  {/if}
</div>
<p class="sr-only" aria-live="polite">{said}</p>

<style>
  .empty {
    color: var(--muted-foreground);
    line-height: 1.5;
  }
  ol {
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--background);
  }
  .dragging {
    cursor: grabbing;
    user-select: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 3rem;
    padding-right: 0.25rem;
    background: var(--background);
  }
  li:first-child {
    border-radius: var(--radius) var(--radius) 0 0;
  }
  li:last-child {
    border-radius: 0 0 var(--radius) var(--radius);
  }
  li + li {
    border-top: 1px solid var(--border);
  }
  li.dragged {
    position: relative;
    z-index: 1;
    box-shadow: var(--shadow-pop);
  }
  .grip {
    display: grid;
    place-items: center;
    align-self: stretch;
    width: 2rem;
    color: var(--muted-foreground);
    cursor: grab;
    touch-action: none;
  }
  .dragging .grip {
    cursor: grabbing;
  }
  /* A stop on the strip map: the line runs through the numbered dots. */
  .number {
    position: relative;
    display: grid;
    place-items: center;
    align-self: stretch;
    width: 1.75rem;
    isolation: isolate;
    font-size: var(--fs-sm);
    font-weight: var(--weight-strong);
    font-variant-numeric: tabular-nums;
  }
  .number::before {
    content: '';
    position: absolute;
    z-index: -2;
    inset: -1px auto 0;
    width: 0.375rem;
    background: var(--line);
    border-inline: 1.5px solid var(--line-stroke, transparent);
  }
  li:first-child .number::before {
    top: 50%;
  }
  li:last-child .number::before {
    bottom: 50%;
  }
  .number::after {
    content: '';
    position: absolute;
    z-index: -1;
    top: calc(50% - 0.8125rem);
    width: 1.625rem;
    height: 1.625rem;
    border: 3px solid var(--foreground);
    border-radius: 50%;
    background: var(--card);
  }
  .name {
    flex: 1;
    min-width: 0;
    padding-block: 0.25rem;
    font-weight: var(--weight-strong);
    line-height: 1.3;
    overflow-wrap: anywhere;
  }
  .buttons {
    display: flex;
    flex: none;
    color: var(--muted-foreground);
  }
  button {
    display: grid;
    place-items: center;
    width: 2.5rem;
    height: 2.75rem;
    border-radius: var(--radius);
    cursor: pointer;
    transition:
      background-color var(--motion-fast) var(--ease-out),
      color var(--motion-fast) var(--ease-out);
  }
  button:hover {
    background: var(--muted);
    color: var(--foreground);
  }
  button[aria-disabled='true'] {
    opacity: 0.35;
    cursor: default;
  }
  button:focus-visible {
    outline: 2px solid var(--ring);
    outline-offset: -2px;
  }
  /* The planner's picker, labelled like the other fields of the administration. */
  .add :global(.picker-label) {
    color: inherit;
    font-size: var(--fs-base);
    letter-spacing: normal;
    text-transform: none;
  }
  .add :global(input[type='text']) {
    min-height: 2.75rem;
    font-size: var(--fs-base);
    font-weight: 500;
  }
  .error {
    display: flex;
    gap: 0.375rem;
    margin-top: 0.375rem;
    color: var(--destructive);
    font-size: var(--fs-sm);
    font-weight: var(--weight-semibold);
  }
  .error :global(svg) {
    flex: none;
    margin-top: 0.1em;
  }
  @media (max-width: 639px) {
    li {
      gap: 0.375rem;
    }
    .grip {
      width: 1.5rem;
    }
    li {
      min-height: 3.25rem;
    }
  }
  @media (max-width: 359px) {
    button {
      width: 2rem;
    }
  }
</style>
