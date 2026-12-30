<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { Button } from '$lib/ui/button';

  /**
   * A question that has to be answered before something is lost. When `confirm` is left out there
   * is nothing to confirm, only to read (the server refused).
   */
  let {
    title,
    confirm,
    danger = true,
    busy = false,
    dismiss = 'Zrušit',
    onconfirm,
    onclose,
    children
  }: {
    title: string;
    confirm?: string;
    /** Red, for what cannot be taken back. */
    danger?: boolean;
    busy?: boolean;
    dismiss?: string;
    onconfirm?: () => void;
    onclose: () => void;
    children: Snippet;
  } = $props();

  let dialog: HTMLDialogElement;
  // The browser keeps focus inside a modal dialog, closes it with Escape and returns the focus.
  onMount(() => dialog.showModal());
</script>

<dialog
  bind:this={dialog}
  class:danger
  aria-labelledby="confirm-title"
  aria-describedby="confirm-text"
  {onclose}
  oncancel={(event) => busy && event.preventDefault()}
  onclick={(event) => event.target === dialog && !busy && dialog.close()}
>
  <div class="box">
    <h2 id="confirm-title">{title}</h2>
    <div class="text" id="confirm-text" aria-live="polite">{@render children()}</div>
    <div class="actions">
      {#if confirm}
        <Button
          variant={danger ? 'destructive' : 'default'}
          onclick={onconfirm}
          aria-disabled={busy}
        >
          {busy ? 'Mažu…' : confirm}
        </Button>
      {/if}
      <!-- The safe answer is the one under Enter. -->
      <Button variant="outline" autofocus disabled={busy} onclick={() => dialog.close()}>
        {dismiss}
      </Button>
    </div>
  </div>
</dialog>

<style>
  dialog {
    width: min(28rem, calc(100vw - 2rem));
    margin: auto;
    padding: 0;
    border: 1px solid var(--border);
    border-top: 6px solid var(--primary);
    border-radius: var(--radius);
    background: var(--card);
    color: var(--foreground);
    box-shadow: var(--shadow-pop);
  }
  .danger {
    border-top-color: var(--destructive);
  }
  dialog::backdrop {
    background: oklch(0 0 0 / 0.5);
  }
  dialog[open] {
    animation: rise var(--motion-normal) var(--ease-out);
  }
  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(0.75rem);
    }
  }
  .box {
    display: grid;
    gap: 1rem;
    padding: 1.25rem 1.5rem 1.5rem;
  }
  h2 {
    font-size: var(--fs-h2);
    font-weight: var(--font-display-weight);
    line-height: var(--lh-tight);
    overflow-wrap: anywhere;
  }
  .text {
    display: grid;
    gap: 0.75rem;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-top: 0.5rem;
  }
  @media (prefers-reduced-motion: reduce) {
    dialog[open] {
      animation: none;
    }
  }
</style>
