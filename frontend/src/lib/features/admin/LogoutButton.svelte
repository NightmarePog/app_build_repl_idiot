<script lang="ts">
  import { LogOut } from '@lucide/svelte';
  import { Button } from '$lib/ui/button';
  import ConfirmDialog from './ConfirmDialog.svelte';

  /** Logs out only after a second yes, so a wrong tap does not cost an unfinished form. */
  let { onleave }: { onleave: () => void } = $props();

  let asking = $state(false);
</script>

<Button variant="outline" onclick={() => (asking = true)}>
  <LogOut data-icon="inline-start" aria-hidden="true" />Odhlásit se
</Button>

{#if asking}
  <ConfirmDialog
    title="Opravdu se chcete odhlásit?"
    confirm="Odhlásit se"
    danger={false}
    onconfirm={() => {
      asking = false;
      onleave();
    }}
    onclose={() => (asking = false)}
  >
    <p>Neuložené změny se ztratí. Pro další úpravy se budete muset znovu přihlásit.</p>
  </ConfirmDialog>
{/if}
