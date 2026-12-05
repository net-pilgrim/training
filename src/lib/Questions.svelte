<script lang="ts">
  import type { Live } from './live.svelte';

  let { page, live }: { page: number; live: Live } = $props();
  let text = $state('');
  let replies = $state<Record<number, string>>({});
  const here = $derived(live.questions.filter((q) => q.page === page));

  function ask() {
    if (!text.trim()) return;
    live.ask(page, text.trim());
    text = '';
  }
</script>

<section>
  <h2>Questions on this page</h2>

  {#each here as q (q.id)}
    <article>
      <p class="q"><b>{q.name}</b> {q.text}</p>
      {#if q.answer}
        <p class="a">{q.answer}</p>
      {:else if live.role === 'instructor'}
        <form onsubmit={(e) => { e.preventDefault(); if (replies[q.id]?.trim()) { live.reply(q.id, replies[q.id].trim()); } }}>
          <input placeholder="Reply" bind:value={replies[q.id]} />
          <button class="button-primary">Send reply</button>
        </form>
      {:else}
        <p class="wait">No answer yet.</p>
      {/if}
    </article>
  {:else}
    <p class="wait">{live.role === 'instructor' ? 'No questions on this page yet.' : 'Nothing asked here yet.'}</p>
  {/each}

  {#if live.role === 'pupil'}
    <form onsubmit={(e) => { e.preventDefault(); ask(); }}>
      <textarea rows="2" maxlength="1000" placeholder="Ask about this page" bind:value={text}></textarea>
      <button class="button-primary" disabled={!text.trim()}>Ask question</button>
    </form>
  {/if}
</section>

<style>
  h2 { font-family: var(--mono); font-size: 0.8rem; font-weight: 500; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); margin: 0 0 var(--s2); padding-top: 0; border-top: 0; }
  article { border-left: 2px solid var(--border); padding-left: 0.75rem; margin: var(--s2) 0; }
  .q { margin: 0 0 0.35rem; font-size: 0.92rem; }
  .a { margin: 0; padding: 0.45rem 0.65rem; background: var(--mark); border-radius: var(--radius); font-size: 0.9rem; }
  .wait { margin: 0; color: var(--muted); font-size: 0.85rem; }
  form { display: grid; gap: var(--s1); max-width: none; margin: var(--s2) 0 0; }
  textarea, input { margin-bottom: 0; resize: vertical; }
  button { margin-bottom: 0; justify-self: start; }
</style>
