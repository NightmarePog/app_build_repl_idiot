<script lang="ts">
  import AdminUnavailable from '$lib/features/admin/AdminUnavailable.svelte';
</script>

<AdminUnavailable onretry={() => location.reload()} />
