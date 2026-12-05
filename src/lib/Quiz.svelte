<script lang="ts">
  import type { Live } from './live.svelte';

  let { id, question, options, page, live }: {
    id: string; question: string; options: string[]; page: number; live: Live;
  } = $props();

  let picked = $state<number | null>(null);
  const done = $derived(live.mine[id] !== undefined);
  const counts = $derived(live.tallies[id] ?? {});
  const total = $derived(Object.values(counts).reduce((a, b) => a + b, 0));
</script>

<fieldset class="quiz">
  <legend>{question}</legend>

  {#if live.role === 'instructor'}
    {#each options as o, i}
      <div class="bar" style="--w: {total ? ((counts[i] ?? 0) / total) * 100 : 0}%">
        <span>{o}</span><b>{counts[i] ?? 0}</b>
      </div>
    {/each}
    <p class="note">{total} {total === 1 ? 'answer' : 'answers'} so far</p>
  {:else}
    {#each options as o, i}
      <label class:chosen={(done ? live.mine[id] : picked) === i}>
        <input type="radio" name={id} value={i} disabled={done} bind:group={picked} />
        {o}
      </label>
    {/each}
    {#if done}
      <p class="note">Answer submitted. It cannot be changed.</p>
    {:else}
      <button class="button-primary" disabled={picked === null} onclick={() => picked !== null && live.submitQuiz(id, page, picked)}>
        Submit answer
      </button>
    {/if}
  {/if}
</fieldset>

<style>
  .quiz { border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg); padding: var(--s2); margin: var(--s2) 0; }
  legend { font-weight: 600; padding: 0 0.4rem; color: var(--text); }
  label { display: flex; align-items: center; gap: 0.5rem; padding: 0.4rem 0.6rem; margin-bottom: 0.25rem; border-radius: var(--radius); font-weight: 400; color: var(--text); cursor: pointer; }
  label.chosen { background: var(--mark); font-weight: 500; }
  .bar { position: relative; display: flex; justify-content: space-between; padding: 0.4rem 0.6rem; margin: 0.3rem 0; border-radius: var(--radius); border: 1px solid var(--border); background: linear-gradient(90deg, var(--mark) var(--w), var(--surface) var(--w)); }
  .note { margin: var(--s1) 0 0; color: var(--muted); font-size: 0.85rem; font-family: var(--mono); }
  button { margin: var(--s1) 0 0; }
</style>
