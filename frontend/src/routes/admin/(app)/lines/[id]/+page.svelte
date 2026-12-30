<script lang="ts">
  import { page } from '$app/state';
  import LineEditor from '$lib/features/admin/LineEditor.svelte';
</script>

<LineEditor id={page.params.id} />
