<script lang="ts">
  import { onDestroy } from 'svelte';
  import { page } from '$app/state';
  import { CircleCheck } from '@lucide/svelte';
  import { forgetNotice, noticeAt } from './notice.svelte';

  /** What the administrator just did, e.g. saved a record from this list; gone once they leave. */
  const here = page.url.pathname;
  const notice = $derived(noticeAt(here));
  onDestroy(() => forgetNotice(here));
</script>

{#if notice}
  <p role="status">
    <CircleCheck class="size-5" aria-hidden="true" />
    <span class="message">
      <span>{notice.text}</span>
      {#if notice.link}
        <!-- The page that announced it resolved the address. -->
        <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
        <a href={notice.link.href}>{notice.link.label}</a>
      {/if}
    </span>
  </p>
{/if}

<style>
  p {
    display: flex;
    gap: 0.625rem;
    margin-bottom: 1rem;
    padding: 0.625rem 0.875rem;
    border-radius: var(--radius);
    background: color-mix(in oklch, var(--status-ok) 14%, transparent);
    font-weight: var(--weight-semibold);
  }
  .message {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.625rem;
  }
  p :global(svg) {
    flex: none;
    margin-top: 0.125rem;
    color: var(--status-ok);
  }
  a {
    color: var(--primary);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
