<script lang="ts">
  import { tick } from 'svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { createLine, updateLine, type Line, type LineDetail } from '$lib/api/generated';
  import LinePlate from '$lib/features/timetable/LinePlate.svelte';
  import AdminForm from './AdminForm.svelte';
  import DeleteLine from './DeleteLine.svelte';
  import Field from './Field.svelte';
  import {
    checkLine,
    colorOf,
    lineDraft,
    lineInput,
    typeOptions,
    type LineErrors
  } from './line-input';
  import { announce } from './notice.svelte';
  import { save, type Failure, type Problem } from './save';

  /** Creates a line, or edits the given one. */
  let { line }: { line: LineDetail | null } = $props();

  const LIST = resolve('/admin/lines');
  const FIELDS = ['number', 'name', 'type', 'color'] as const;

  // The form keeps what was typed; the page creates a new one for another line.
  // svelte-ignore state_referenced_locally
  const draft = $state(lineDraft(line));
  let sending = $state(false);
  let deleting = $state(false);
  let failure = $state<Failure | null>(null);
  let refused = $state.raw<Problem[]>([]);
  let errors = $state<LineErrors>({});

  const unplaced = $derived(
    refused.filter(({ field }) => !FIELDS.some((known) => known === field))
  );
  const types = typeOptions(draft.type);
  /** The last usable colour stays in the preview while another one is being typed. */
  let usable = colorOf(lineDraft(null).color)!;
  const color = $derived.by(() => {
    const now = colorOf(draft.color);
    if (now) usable = now;
    return usable;
  });

  /** A corrected field stops complaining at once; new complaints wait for the next save. */
  function recheck(field: keyof LineErrors) {
    if (errors[field]) errors[field] = checkLine(draft)[field];
    if (failure === 'invalid' && !FIELDS.some((known) => errors[known])) failure = null;
  }

  async function submit() {
    refused = [];
    errors = checkLine(draft);
    failure = Object.keys(errors).length ? 'invalid' : null;
    if (failure) return showFirst();
    sending = true;
    const body = lineInput(draft);
    const result = await save<Line>((signal) =>
      line ? updateLine({ path: { id: line.id }, body, signal }) : createLine({ body, signal })
    );
    sending = false;
    if (result.kind === 'done') {
      const id = String(result.data.id);
      if (line) {
        announce(LIST, {
          text: `Linka ${result.data.number} je uložená.`,
          link: { href: resolve('/(map)/lines/[id]', { id }), label: 'Zobrazit pro cestující' }
        });
        await goto(LIST);
      } else {
        // A new line has nowhere to go yet: on to its routes.
        const page = resolve('/admin/(app)/lines/[id]', { id });
        announce(page, { text: `Linka ${result.data.number} je uložená. Přidejte jí trasu.` });
        await goto(page, { replaceState: true });
      }
      return;
    }
    if (result.kind === 'invalid') {
      refused = result.problems;
      errors = Object.fromEntries(refused.map(({ field, message }) => [field, message]));
    }
    failure = result.kind;
    showFirst();
  }

  async function showFirst() {
    await tick();
    const first = FIELDS.find((field) => errors[field]);
    if (first) document.getElementById(`line-${first}`)?.focus();
  }
</script>

<AdminForm
  title={line ? `Linka ${line.number}` : 'Nová linka'}
  list={{ href: LIST, label: 'Všechny linky' }}
  submit="Uložit linku"
  remove="Smazat linku"
  {sending}
  {failure}
  {unplaced}
  onsubmit={submit}
  ondelete={line ? () => (deleting = true) : undefined}
>
  <div class="columns">
    <div class="fields">
      <Field id="line-number" label="Číslo" error={errors.number}>
        {#snippet control(attributes)}
          <input
            {...attributes}
            type="text"
            required
            autocomplete="off"
            spellcheck="false"
            bind:value={draft.number}
            oninput={() => recheck('number')}
          />
        {/snippet}
      </Field>
      <Field id="line-type" label="Typ" error={errors.type}>
        {#snippet control(attributes)}
          <select {...attributes} bind:value={draft.type} onchange={() => recheck('type')}>
            {#each types as { value, label } (value)}<option {value}>{label}</option>{/each}
          </select>
        {/snippet}
      </Field>
      <div class="whole">
        <Field
          id="line-name"
          label="Název"
          hint="Uveďte obě konečné, například Hopper Hall – Campus Gate."
          error={errors.name}
        >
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
      </div>
      <Field id="line-color" label="Barva" error={errors.color}>
        {#snippet control(attributes)}
          <span class="color">
            <input
              type="color"
              aria-label="Vybrat barvu z palety"
              value={color.toLowerCase()}
              oninput={(event) => {
                draft.color = event.currentTarget.value.toUpperCase();
                recheck('color');
              }}
            />
            <input
              {...attributes}
              type="text"
              required
              autocomplete="off"
              spellcheck="false"
              bind:value={draft.color}
              oninput={() => recheck('color')}
            />
          </span>
        {/snippet}
      </Field>
    </div>
    <figure>
      <figcaption>Náhled</figcaption>
      <div class="preview">
        <LinePlate number={draft.number.trim() || '?'} {color} size="lg" />
        <span>{draft.name.trim() || 'Název linky'}</span>
      </div>
    </figure>
  </div>
</AdminForm>

{#if deleting && line}
  <DeleteLine
    {line}
    onclose={() => (deleting = false)}
    ondeleted={() => {
      announce(LIST, { text: `Linka ${line.number} je smazaná.` });
      void goto(LIST, { replaceState: true });
    }}
  />
{/if}

<style>
  .columns {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
    gap: 1.5rem 2rem;
  }
  .fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-content: start;
    gap: 1.25rem 0.75rem;
  }
  .whole {
    grid-column: 1 / -1;
  }
  @media (max-width: 479px) {
    .fields :global(.field:has(.color)) {
      grid-column: 1 / -1;
    }
  }
  .color {
    display: flex;
    gap: 0.5rem;
  }
  .fields .color input[type='color'] {
    flex: none;
    width: 3.5rem;
    padding: 0.25rem;
    cursor: pointer;
  }
  figcaption {
    margin-bottom: 0.375rem;
    font-weight: var(--weight-strong);
  }
  .preview {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 1.25rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--background);
    font-size: var(--fs-xl);
    font-weight: var(--font-display-weight);
    line-height: 1.2;
  }
  .preview span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
</style>
