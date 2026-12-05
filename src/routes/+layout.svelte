<script lang="ts">
  import '@dvoina/skeleton-ng/styles.css';
  import '@dvoina/skeleton-ng/theme-toggle.js';

  let { children } = $props();
</script>

<theme-toggle></theme-toggle>
{@render children()}
