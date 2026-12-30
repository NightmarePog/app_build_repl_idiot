<script lang="ts">
  import { CircleAlert } from '@lucide/svelte';

  /** What is wrong with a field, right where it is. `id` ties it to the control it describes. */
  let { text, id, role }: { text: string; id?: string; role?: 'alert' } = $props();
</script>

<p {id} {role}><CircleAlert class="size-4" aria-hidden="true" />{text}</p>

<style>
  p {
    grid-column: 1 / -1;
    display: flex;
    gap: 0.375rem;
    color: var(--destructive);
    font-size: var(--fs-sm);
    font-weight: var(--weight-semibold);
    line-height: 1.35;
  }
  p :global(svg) {
    flex: none;
    margin-top: 0.1em;
  }
</style>
