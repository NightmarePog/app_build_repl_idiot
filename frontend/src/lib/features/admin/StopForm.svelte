<script lang="ts">
  import { tick } from 'svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { createStop, updateStop, type Stop } from '$lib/api/generated';
  import { EQUIPMENT } from '$lib/features/stops/amenities';
  import StopImage from '$lib/features/stops/StopImage.svelte';
  import LinePlate from '$lib/features/timetable/LinePlate.svelte';
  import AdminForm from './AdminForm.svelte';
  import DeleteStop from './DeleteStop.svelte';
  import Field from './Field.svelte';
  import StopPlace from './StopPlace.svelte';
  import type { StopWithLines } from './data';
  import { announce } from './notice.svelte';
  import { save, type Problem } from './save';
  import { checkStop, stopDraft, stopInput, type StopErrors } from './stop-input';

  /** Creates a stop, or edits the given one. */
  let { stop, others }: { stop: StopWithLines | null; others: Stop[] } = $props();

  const LIST = resolve('/admin/stops');
  const FIELDS = ['name', 'image_url', 'x', 'y'] as const;

  // The form keeps what was typed; the page creates a new one for another stop.
  // svelte-ignore state_referenced_locally
  const draft = $state(stopDraft(stop));
  let sending = $state(false);
  let deleting = $state(false);
  let failure = $state<'invalid' | 'missing' | 'login' | 'unavailable' | null>(null);
  let refused = $state.raw<Problem[]>([]);
  let errors = $state<StopErrors>({});

  const unplaced = $derived(
    refused.filter(({ field }) => !FIELDS.some((known) => known === field))
  );
  /** Only an address that could be saved is worth asking for. */
  const photo = $derived(checkStop(draft).image_url ? null : draft.image_url.trim() || null);

  /** A corrected field stops complaining at once; new complaints wait for the next save. */
  function recheck(...fields: (keyof StopErrors)[]) {
    const now = checkStop(draft);
    for (const field of fields) if (errors[field]) errors[field] = now[field];
    if (failure === 'invalid' && !FIELDS.some((field) => errors[field])) failure = null;
  }

  async function submit() {
    refused = [];
    errors = checkStop(draft);
    failure = Object.keys(errors).length ? 'invalid' : null;
    if (failure) return showFirst();
    sending = true;
    const body = stopInput(draft);
    const result = await save<Stop>((signal) =>
      stop ? updateStop({ path: { id: stop.id }, body, signal }) : createStop({ body, signal })
    );
    sending = false;
    if (result.kind === 'done') {
      announce({
        text: `Zastávka ${result.data.name} je uložená.`,
        link: {
          href: resolve('/(map)/stops/[id]', { id: String(result.data.id) }),
          label: 'Zobrazit pro cestující'
        }
      });
      await goto(LIST);
      return;
    }
    if (result.kind === 'invalid') {
      refused = result.problems;
      errors = Object.fromEntries(refused.map(({ field, message }) => [field, message]));
    }
    failure = result.kind === 'conflict' ? 'unavailable' : result.kind;
    showFirst();
  }

  async function showFirst() {
    await tick();
    const first = FIELDS.find((field) => errors[field]);
    if (first) document.getElementById(`stop-${first.replace('_url', '')}`)?.focus();
  }
</script>

<AdminForm
  title={stop?.name ?? 'Nová zastávka'}
  list={{ href: LIST, label: 'Všechny zastávky' }}
  submit="Uložit zastávku"
  remove="Smazat zastávku"
  {sending}
  {failure}
  {unplaced}
  onsubmit={submit}
  ondelete={stop ? () => (deleting = true) : undefined}
>
  <div class="columns">
    <div class="column">
      <Field id="stop-name" label="Název" error={errors.name}>
        {#snippet control(attributes)}
          <input
            {...attributes}
            type="text"
            required
            autocomplete="off"
            bind:value={draft.name}
            oninput={() => recheck('name')}
          />
        {/snippet}
      </Field>

      <Field id="stop-image" label="Adresa fotografie" optional error={errors.image_url}>
        {#snippet control(attributes)}
          <input
            {...attributes}
            type="url"
            inputmode="url"
            autocomplete="off"
            spellcheck="false"
            placeholder="https://"
            bind:value={draft.image_url}
            oninput={() => recheck('image_url')}
          />
        {/snippet}
      </Field>
      {#if photo}
        <div class="photo">
          <StopImage
            src={photo}
            name={draft.name.trim() || 'bez názvu'}
            missing="Z této adresy se obrázek nepodařilo načíst"
          />
        </div>
      {/if}

      <fieldset>
        <legend>Vybavení</legend>
        {#each EQUIPMENT as { field, label, icon: Icon } (field)}
          <label class="flag">
            <input type="checkbox" bind:checked={draft[field]} />
            <Icon class="size-5" aria-hidden="true" />{label}
          </label>
        {/each}
      </fieldset>

      {#if stop}
        <div class="lines">
          <h2>Linky</h2>
          <p>
            {#each stop.lines as line (line.id)}
              <LinePlate number={line.number} color={line.color} size="sm" label />
            {/each}
            <span
              >{stop.is_transfer
                ? 'Přestupní zastávka'
                : stop.lines.length
                  ? 'Bez přestupu'
                  : 'Zatím neleží na žádné trase'}</span
            >
          </p>
        </div>
      {/if}
    </div>
    <StopPlace
      bind:x={draft.x}
      bind:y={draft.y}
      {others}
      {errors}
      onchange={() => recheck('x', 'y')}
    />
  </div>
</AdminForm>

{#if deleting && stop}
  <DeleteStop
    {stop}
    onclose={() => (deleting = false)}
    ondeleted={() => {
      announce({ text: `Zastávka ${stop.name} je smazaná.` });
      void goto(LIST, { replaceState: true });
    }}
  />
{/if}

<style>
  .columns {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    gap: 1.5rem 2rem;
  }
  .column {
    display: grid;
    align-content: start;
    gap: 1.25rem;
    min-width: 0;
  }
  .photo {
    max-width: 14rem;
    overflow: hidden;
    border-radius: var(--radius);
  }
  legend,
  h2 {
    margin-bottom: 0.25rem;
    font-size: var(--fs-base);
    font-weight: var(--weight-strong);
  }
  .flag {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    min-height: 2.75rem;
    cursor: pointer;
  }
  .flag + .flag {
    border-top: 1px solid var(--border);
  }
  .flag input {
    width: 1.25rem;
    height: 1.25rem;
    accent-color: var(--primary);
    cursor: pointer;
  }
  .flag :global(svg) {
    color: var(--muted-foreground);
  }
  .lines p {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.375rem;
  }
  .lines span {
    color: var(--muted-foreground);
  }
</style>
