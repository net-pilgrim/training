<script lang="ts">
  import type { Live } from './live.svelte';

  let { live }: { live: Live } = $props();
  const items = [
    ['clarity', 'The material was explained clearly'],
    ['pace', 'The pace suited me'],
    ['useful', 'I can use what I learned']
  ] as const;
  let v = $state({ clarity: 3, pace: 3, useful: 3, comment: '' });

  const avg = (k: 'clarity' | 'pace' | 'useful') =>
    live.evals.length ? (live.evals.reduce((a, e) => a + e[k], 0) / live.evals.length).toFixed(1) : '–';
</script>

<h1>Course evaluation</h1>

{#if live.role === 'instructor'}
  <p>{live.evals.length} {live.evals.length === 1 ? 'response' : 'responses'}.</p>
  <table>
    <tbody>
      {#each items as [k, label]}
        <tr><td>{label}</td><td><b>{avg(k)}</b> / 5</td></tr>
      {/each}
    </tbody>
  </table>
  {#each live.evals.filter((e) => e.comment) as e}
    <blockquote><b>{e.name}</b> {e.comment}</blockquote>
  {/each}
{:else if live.evalSent}
  <p>Thank you. Your evaluation was received.</p>
{:else}
  <p>Rate each statement from 1 (disagree) to 5 (agree).</p>
  {#each items as [k, label]}
    <div class="row">
      <span>{label}</span>
      <span class="scale">
        {#each [1, 2, 3, 4, 5] as n}
          <label><input type="radio" name={k} value={n} bind:group={v[k]} />{n}</label>
        {/each}
      </span>
    </div>
  {/each}
  <textarea rows="3" maxlength="2000" placeholder="Anything else? (optional)" bind:value={v.comment}></textarea>
  <button class="button-primary" onclick={() => live.submitEval(v)}>Send evaluation</button>
{/if}

<style>
  .row { display: flex; justify-content: space-between; align-items: center; gap: var(--s2); padding: var(--s1) 0; margin-block: 0; border-bottom: 1px solid var(--border); }
  .scale { display: flex; flex-wrap: nowrap; gap: 0.65rem; }
  .scale label { display: inline-flex; align-items: center; gap: 0.25rem; margin: 0; font-weight: 500; color: var(--text); cursor: pointer; }
  textarea { margin: var(--s2) 0 var(--s1); }
  table { width: 100%; border-collapse: collapse; margin-bottom: var(--s2); }
  td { padding: 0.3rem 1.5rem 0.3rem 0; }
  blockquote { margin: var(--s1) 0; padding-left: 0.85rem; border-left: 2px solid var(--accent); color: var(--text); }
</style>
