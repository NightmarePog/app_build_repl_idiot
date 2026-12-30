<script lang="ts">
  import { page } from '$app/state';
  import TripEditor from '$lib/features/admin/TripEditor.svelte';
</script>

<TripEditor id={page.params.id} route={page.url.searchParams.get('trasa')} />
