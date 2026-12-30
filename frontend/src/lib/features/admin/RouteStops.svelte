<script lang="ts">
  import { isPale } from '$lib/features/lines/line-style';

  /** Stops of a route as a strip map in the line's colour. */
  let { stops, color }: { stops: { id: number; name: string }[]; color: string } = $props();
</script>

<ol class:line-cased={isPale(color)} style:--line={color}>
  {#each stops as stop (stop.id)}<li>{stop.name}</li>{/each}
</ol>

<style>
  li {
    position: relative;
    padding: 0.25rem 0 0.25rem 1.75rem;
    line-height: 1.4;
  }
  li:is(:first-child, :last-child) {
    font-weight: var(--weight-strong);
  }
  /* The line, from the first dot to the last. */
  li::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0.3125rem;
    width: 0.375rem;
    background: var(--line);
    border-inline: 1.5px solid var(--line-stroke, transparent);
  }
  li:first-child::before {
    top: 50%;
  }
  li:last-child::before {
    bottom: 50%;
  }
  li::after {
    content: '';
    position: absolute;
    top: calc(50% - 0.5rem);
    left: 0;
    width: 1rem;
    height: 1rem;
    border: 3px solid var(--foreground);
    border-radius: 50%;
    background: var(--card);
  }
</style>
