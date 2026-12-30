<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { LogOut } from '@lucide/svelte';
  import PageHeader from '$lib/components/PageHeader.svelte';
  import { PAGE_KINDS } from '$lib/page-kinds';
  import { Button } from '$lib/ui/button';
  import { currentSession, signOut } from './session.svelte';

  /** `outage`: the server cannot confirm the login. Otherwise the page itself failed. */
  let { outage = false, onretry }: { outage?: boolean; onretry: () => void } = $props();

  /** Works without the server too: the login is always removed from this browser. */
  async function leave() {
    void signOut().catch(() => {});
    await goto(resolve('/admin/login'), { replaceState: true });
  }
</script>

<svelte:head>
  <title>Administrace není dostupná | TdA</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="unavailable">
  <PageHeader
    kind={PAGE_KINDS.admin.label}
    icon={PAGE_KINDS.admin.icon}
    title={outage ? 'Server neodpovídá' : 'Něco se pokazilo'}
  >
    {#snippet meta()}
      <p>
        {outage
          ? 'Přihlášení teď nejde ověřit. Zkuste to za chvíli znovu.'
          : 'Stránku se nepodařilo zobrazit. Zkuste ji načíst znovu.'}
      </p>
    {/snippet}
  </PageHeader>
  <div class="actions">
    <Button onclick={onretry}>Načíst znovu</Button>
    {#if currentSession()}
      <Button variant="outline" onclick={leave}>
        <LogOut data-icon="inline-start" aria-hidden="true" />Odhlásit se
      </Button>
    {/if}
  </div>
</div>

<style>
  .unavailable {
    max-width: 42rem;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
  }
</style>
