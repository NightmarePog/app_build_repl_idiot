<script lang="ts">
  import type { Snippet } from 'svelte';
  import { CircleAlert } from '@lucide/svelte';

  type Control = {
    id: string;
    'aria-invalid': 'true' | undefined;
    'aria-describedby': string | undefined;
  };

  /** A labelled form control with its hint and, right under it, what is wrong with it. */
  let {
    id,
    label,
    optional = false,
    hint,
    error,
    control
  }: {
    id: string;
    label: string;
    optional?: boolean;
    hint?: string;
    error?: string;
    control: Snippet<[Control]>;
  } = $props();

  const describedBy = $derived(
    [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined
  );
</script>

<div class="field">
  <label for={id}>
    {label}{#if optional}<span class="optional">nepovinné</span>{/if}
  </label>
  {@render control({
    id,
    'aria-invalid': error ? 'true' : undefined,
    'aria-describedby': describedBy
  })}
  {#if error}
    <p class="error" id={`${id}-error`}>
      <CircleAlert class="size-4" aria-hidden="true" />{error}
    </p>
  {/if}
  {#if hint}<p class="hint" id={`${id}-hint`}>{hint}</p>{/if}
</div>

<style>
  .field {
    display: grid;
    align-content: start;
    gap: 0.375rem;
    min-width: 0;
  }
  label {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.75rem;
    font-weight: var(--weight-strong);
  }
  .optional,
  .hint {
    color: var(--muted-foreground);
    font-size: var(--fs-sm);
    font-weight: 500;
  }
  .field :global(:is(input:not([type='checkbox']), select)) {
    width: 100%;
    height: 2.75rem;
    padding: 0 0.875rem;
    border: 1px solid var(--input);
    border-radius: var(--radius);
    background: var(--background);
    color: var(--foreground);
    font: inherit;
    transition:
      border-color var(--motion-fast) var(--ease-out),
      box-shadow var(--motion-fast) var(--ease-out);
  }
  .field :global(input::placeholder) {
    color: var(--muted-foreground);
    opacity: 0.8;
  }
  .field :global(:is(input, select):focus-visible) {
    border-color: var(--ring);
    outline: none;
    box-shadow: 0 0 0 3px color-mix(in oklch, var(--ring) 22%, transparent);
  }
  .field :global(:is(input, select)[aria-invalid='true']:not([type='checkbox'])) {
    border-color: var(--destructive);
  }
  .field :global(:is(input, select)[aria-invalid='true']:focus-visible) {
    box-shadow: 0 0 0 3px color-mix(in oklch, var(--destructive) 25%, transparent);
  }
  .error {
    display: flex;
    gap: 0.375rem;
    color: var(--destructive);
    font-size: var(--fs-sm);
    font-weight: var(--weight-semibold);
    line-height: 1.35;
  }
  .error :global(svg) {
    flex: none;
    margin-top: 0.1em;
  }
</style>
