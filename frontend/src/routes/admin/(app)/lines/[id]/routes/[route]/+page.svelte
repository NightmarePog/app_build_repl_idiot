<script lang="ts">
  import { page } from '$app/state';
  import RouteEditor from '$lib/features/admin/RouteEditor.svelte';
</script>

<RouteEditor line={page.params.id!} id={page.params.route} />
