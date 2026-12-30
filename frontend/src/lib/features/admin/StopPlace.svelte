<script lang="ts">
  import { MapPinOff } from '@lucide/svelte';
  import type { Stop } from '$lib/api/generated';
  import { loadNetwork } from '$lib/features/network/lines.svelte';
  import { campusPlace, mapPosition } from '$lib/features/network/place';
  import TransitMap from '$lib/features/network/TransitMap.svelte';
  import { Button } from '$lib/ui/button';
  import Field from './Field.svelte';
  import { coordinate, parseCoordinate, type StopErrors } from './stop-input';

  /** Where the stop is: picked on the map or typed as campus coordinates. */
  let {
    x = $bindable(),
    y = $bindable(),
    others,
    errors,
    onchange
  }: {
    x: string;
    y: string;
    /** The other stops, drawn for orientation. */
    others: Stop[];
    errors: StopErrors;
    onchange: () => void;
  } = $props();

  // The lines help to place the stop next to the right street.
  $effect(() => void loadNetwork());

  const at = $derived.by(() => {
    const [across, down] = [parseCoordinate(x), parseCoordinate(y)];
    return Number.isNaN(across) || Number.isNaN(down) ? null : mapPosition(across, down);
  });
  /** The map opens at the stop and then stays where the administrator moves it. */
  // svelte-ignore state_referenced_locally
  const opened = at ? [at] : null;
</script>

<fieldset>
  <legend>Poloha na mapě <span>nepovinné</span></legend>
  <div class="map">
    <TransitMap
      compact
      label="Poloha zastávky"
      stops={others.filter((stop) => mapPosition(stop.x, stop.y))}
      focusStops={[]}
      legend={false}
      fit={opened}
      pin={at}
      onplace={(target) => {
        const place = campusPlace(target);
        x = coordinate(place.x);
        y = coordinate(place.y);
        onchange();
      }}
    />
  </div>
  <p class="hint">
    Vyberte místo přímo na mapě, nebo zadejte souřadnice. Kampus má na obou osách 0 až 100, svisle
    se počítá od severu.
  </p>
  <div class="pair">
    <Field id="stop-x" label="Vodorovně (x)" error={errors.x}>
      {#snippet control(attributes)}
        <input
          {...attributes}
          type="text"
          inputmode="decimal"
          autocomplete="off"
          bind:value={x}
          oninput={onchange}
        />
      {/snippet}
    </Field>
    <Field id="stop-y" label="Svisle (y)" error={errors.y}>
      {#snippet control(attributes)}
        <input
          {...attributes}
          type="text"
          inputmode="decimal"
          autocomplete="off"
          bind:value={y}
          oninput={onchange}
        />
      {/snippet}
    </Field>
  </div>
  {#if x || y}
    <Button
      variant="ghost"
      class="justify-self-start"
      onclick={() => {
        x = y = '';
        onchange();
      }}
    >
      <MapPinOff data-icon="inline-start" aria-hidden="true" />Odebrat z mapy
    </Button>
  {/if}
</fieldset>

<style>
  fieldset {
    display: grid;
    align-content: start;
    gap: 0.75rem;
    min-width: 0;
  }
  legend {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    width: 100%;
    margin-bottom: 0.375rem;
    font-weight: var(--weight-strong);
  }
  legend span,
  .hint {
    color: var(--muted-foreground);
    font-size: var(--fs-sm);
    font-weight: 500;
  }
  .map {
    --map-ratio: 4 / 3;
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: var(--radius);
  }
  .pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
  }
</style>
