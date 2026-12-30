<script lang="ts">
  import { page } from '$app/state';
  import StopEditor from '$lib/features/admin/StopEditor.svelte';
</script>

<StopEditor id={page.params.id} />
