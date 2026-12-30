<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { fly } from 'svelte/transition';
  import { X } from '@lucide/svelte';
  import { motionMs } from '$lib/motion';
  import type { Stop } from '$lib/api/generated';
  import LineBadge from '$lib/features/network/LineBadge.svelte';
  import { linesOf } from '$lib/features/network/lines.svelte';
  import { fold } from './planner';

  /**
   * Stop autocomplete (ARIA 1.2 combobox with a listbox popup). Typing filters the stops,
   * ignoring diacritics and case; arrows move, Enter picks, Escape closes. The chosen stop id is
   * also posted as a hidden field, so the form works without JavaScript too.
   */
  let {
    id,
    name,
    label,
    placeholder,
    stops,
    value = $bindable(null),
    error = null,
    inline = false,
    none = (typed) => `Žádná zastávka neodpovídá „${typed}“`,
    onpick
  }: {
    id: string;
    name: string;
    label: string;
    placeholder: string;
    stops: Stop[];
    value?: number | null;
    error?: string | null;
    /** Borderless, caption inside the field: for a form that draws the box (the route card). */
    inline?: boolean;
    /** What the list says when nothing matches the typed text. */
    none?: (typed: string) => string;
    onpick?: () => void;
  } = $props();

  let input: HTMLInputElement | undefined = $state();
  const initial = untrack(() => stops.find((s) => s.id === value)?.name ?? '');
  let text = $state(initial);
  let open = $state(false);
  let active = $state(0);
  let typed = $state(false);

  // On a slow connection people type before the page comes alive; that text is kept.
  onMount(() => {
    if (text === initial) return;
    typed = true;
    open = document.activeElement === input;
  });

  // Follow outside changes (swap, URL, stops arriving) unless the user is mid-typing.
  $effect(() => {
    const picked = stops.find((s) => s.id === value);
    if (!untrack(() => typed)) text = picked?.name ?? (value === null ? '' : untrack(() => text));
  });

  const matches = $derived.by(() => {
    const query = fold(text);
    const picked = stops.find((s) => s.id === value);
    // A picked stop shows the whole list again when reopened, so changing it is one click.
    if (!query || (picked && !typed)) return stops;
    const starts = stops.filter((s) => fold(s.name).startsWith(query));
    const contains = stops.filter(
      (s) => !fold(s.name).startsWith(query) && fold(s.name).includes(query)
    );
    return [...starts, ...contains];
  });

  function pick(stop: Stop) {
    value = stop.id;
    text = stop.name;
    typed = false;
    open = false;
    onpick?.();
  }

  /**
   * Leaving the field with an exact (or the only) match picks it; an emptied field picks nothing.
   * A form calls it before sending, which can come sooner. False: the text is no stop.
   */
  export function commit() {
    const query = fold(text);
    if (!typed) return !query || value !== null;
    typed = false;
    const exact = stops.find((s) => fold(s.name) === query);
    const chosen = exact ?? (matches.length === 1 ? matches[0] : null);
    if (chosen && query) pick(chosen);
    else if (!query) value = null;
    return !query || !!chosen;
  }

  function keydown(event: KeyboardEvent) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        open = true;
        active = 0;
        return;
      }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      active = (active + step + matches.length) % Math.max(matches.length, 1);
    } else if (event.key === 'Enter' && open && matches[active]) {
      event.preventDefault();
      pick(matches[active]);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      open = false;
    }
  }

  $effect(() => {
    if (!open) return;
    document.getElementById(`${id}-opt-${active}`)?.scrollIntoView({ block: 'nearest' });
  });

  function clear() {
    value = null;
    text = '';
    typed = false;
    input?.focus();
  }

  export function focus() {
    input?.focus();
  }
</script>

<div class="picker" class:inline class:invalid={!!error}>
  <label for={id} class="picker-label">{label}</label>
  <input
    bind:this={input}
    {id}
    type="text"
    role="combobox"
    autocomplete="off"
    spellcheck="false"
    aria-autocomplete="list"
    aria-expanded={open}
    aria-controls={`${id}-list`}
    aria-activedescendant={open && matches[active] ? `${id}-opt-${active}` : undefined}
    aria-invalid={error ? true : undefined}
    aria-describedby={error ? `${id}-error` : undefined}
    {placeholder}
    bind:value={text}
    oninput={() => {
      typed = true;
      open = true;
      active = 0;
    }}
    onfocus={(event) => {
      open = true;
      active = Math.max(
        0,
        matches.findIndex((s) => s.id === value)
      );
      event.currentTarget.select();
    }}
    onblur={() => {
      // Let a click on an option land before the list closes.
      setTimeout(() => {
        open = false;
        commit();
      }, 120);
    }}
    onkeydown={keydown}
  />
  <input type="hidden" {name} value={value ?? ''} />
  {#if inline && text}
    <button
      type="button"
      class="clear"
      aria-label={`Vymazat: ${label}`}
      onpointerdown={(event) => event.preventDefault()}
      onclick={clear}><X size={16} aria-hidden="true" /></button
    >
  {/if}
  {#if open}
    <ul
      class="options"
      transition:fly={{ y: -4, duration: motionMs(140) }}
      id={`${id}-list`}
      role="listbox"
      aria-label={label}
      tabindex="-1"
    >
      {#each matches as stop, index (stop.id)}
        <li
          id={`${id}-opt-${index}`}
          role="option"
          aria-selected={index === active}
          class:active={index === active}
          onpointerdown={(event) => {
            event.preventDefault();
            pick(stop);
          }}
          onpointermove={() => (active = index)}
        >
          <span class="option-name">{stop.name}</span>
          <span class="option-lines" aria-hidden="true">
            {#each linesOf(stop.name) as line (line)}<LineBadge id={line} size="sm" />{/each}
          </span>
        </li>
      {:else}
        <li class="empty" role="option" aria-selected="false" aria-disabled="true">
          {none(text)}
        </li>
      {/each}
    </ul>
  {/if}
  {#if error}<p class="error" id={`${id}-error`}>{error}</p>{/if}
</div>

<style>
  .picker {
    position: relative;
    display: grid;
    gap: 0.25rem;
    min-width: 0;
  }
  .picker-label {
    color: var(--muted-foreground);
    font-size: var(--fs-xs);
    font-weight: var(--weight-strong);
    letter-spacing: var(--tracking-eyebrow);
    text-transform: uppercase;
  }
  input[type='text'] {
    width: 100%;
    min-height: 3rem;
    padding: 0 0.875rem;
    border: 1px solid var(--input);
    border-radius: var(--radius);
    background: var(--background);
    color: var(--foreground);
    font: inherit;
    font-size: var(--fs-lg);
    font-weight: var(--weight-strong);
  }
  input[type='text']::placeholder {
    color: var(--muted-foreground);
    font-weight: var(--weight-regular);
  }
  input[type='text']:focus-visible {
    outline: 2px solid var(--ring);
    outline-offset: 1px;
  }
  .invalid input[type='text'] {
    border-color: var(--destructive);
  }
  .error {
    color: var(--destructive);
    font-size: var(--fs-sm);
    font-weight: var(--weight-strong);
  }
  /* Inline: the card around the form is the field box; the caption sits inside, top left. */
  .inline {
    gap: 0;
  }
  .inline .picker-label {
    position: absolute;
    top: 0.55rem;
    left: 0.875rem;
    pointer-events: none;
    font-size: 0.6875rem;
  }
  .inline input[type='text'] {
    min-height: 3.75rem;
    padding: 1.35rem 2.5rem 0.4rem 0.875rem;
    border: 0;
    border-radius: 0;
    background: transparent;
    text-overflow: ellipsis;
  }
  .inline input[type='text']:focus-visible {
    outline: none;
  }
  .inline:focus-within .picker-label {
    color: var(--primary);
  }
  .inline .error {
    padding: 0 0.875rem 0.5rem;
  }
  .clear {
    position: absolute;
    /* Centred on the 3.75rem field, not the whole picker (an error line may follow). */
    top: 1.875rem;
    right: 0.25rem;
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    translate: 0 -50%;
    border-radius: 50%;
    color: var(--muted-foreground);
    cursor: pointer;
    transition:
      background-color var(--motion-fast) var(--ease-out),
      color var(--motion-fast) var(--ease-out);
  }
  .clear:hover {
    background: var(--muted);
    color: var(--foreground);
  }
  .clear:focus-visible {
    outline: 2px solid var(--ring);
  }
  .options {
    position: absolute;
    top: calc(100% + 0.25rem);
    left: 0;
    right: 0;
    z-index: 20;
    max-height: 18rem;
    overflow-y: auto;
    padding: 0.25rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--popover);
    color: var(--popover-foreground);
    box-shadow: var(--shadow-pop);
  }
  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    min-height: 2.75rem;
    padding: 0.375rem 0.625rem;
    border-radius: var(--radius);
    cursor: pointer;
  }
  li.active {
    background: var(--accent);
    color: var(--accent-foreground);
  }
  .option-name {
    font-weight: var(--weight-strong);
  }
  .option-lines {
    display: inline-flex;
    gap: 0.25rem;
  }
  .empty {
    color: var(--muted-foreground);
    cursor: default;
  }
</style>
