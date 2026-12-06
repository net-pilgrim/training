<script lang="ts">
  import { onMount } from 'svelte';
  import { Live } from '$lib/live.svelte';
  import { slides, evalPage, pageCount } from '$lib/slides';
  import Scribble from '$lib/Scribble.svelte';
  import Quiz from '$lib/Quiz.svelte';
  import Questions from '$lib/Questions.svelte';
  import Evaluation from '$lib/Evaluation.svelte';
  import type { Tool } from '$lib/types';

  const live = new Live();
  let token = $state('');
  let uid = '';
  let name = $state('');
  let started = $state(false);
  let pen = $state(false);
  let color = $state('#e03131');
  let following = $state(true);
  let local = $state(0);

  let tool = $state<Tool>('pen');
  let strokeWidth = $state(0.004);

  const tools: { id: Tool; label: string }[] = [
    { id: 'pen', label: 'Pen' },
    { id: 'highlighter', label: 'Highlight' },
    { id: 'arrow', label: 'Arrow' },
    { id: 'rect', label: 'Box' },
    { id: 'ellipse', label: 'Oval' },
    { id: 'line', label: 'Line' },
    { id: 'text', label: 'Text' }
  ];
  const widths = [
    { w: 0.0025, label: 'S' },
    { w: 0.004, label: 'M' },
    { w: 0.007, label: 'L' }
  ];
  const colors = ['#e03131', '#1971c2', '#2f9e44', '#f08c00', '#1e1e1e'];

  const boss = $derived(live.role === 'instructor');
  const view = $derived(boss || following ? live.page : local);

  function start() {
    localStorage.setItem('name', name.trim());
    started = true;
    live.connect(token, uid, name.trim());
  }

  onMount(() => {
    const t = new URL(location.href).searchParams.get('t');
    if (t) { localStorage.setItem('token', t); history.replaceState(null, '', location.pathname); }
    token = localStorage.getItem('token') ?? '';
    uid = localStorage.getItem('uid') ?? crypto.randomUUID();
    localStorage.setItem('uid', uid);
    name = localStorage.getItem('name') ?? '';
    if (token.startsWith('instructor.')) { name = 'Instructor'; start(); }
    else if (token && name) start();
  });

  function go(p: number) {
    const next = Math.min(pageCount - 1, Math.max(0, p));
    if (boss) live.goto(next);
    else { following = false; local = next; }
  }
  function key(e: KeyboardEvent) {
    if ((e.target as HTMLElement).closest('input, textarea')) return;
    if (boss && pen) {
      if (e.key === 'Escape') { pen = false; return; }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        live.undo(view);
        return;
      }
      const numKey = parseInt(e.key);
      if (numKey >= 1 && numKey <= 6) {
        tool = tools[numKey - 1].id;
        return;
      }
    }
    if (e.key === 'ArrowRight') go(view + 1);
    if (e.key === 'ArrowLeft') go(view - 1);
  }
  function rejoin() { following = true; }

  function exportAll() {
    const data = { exportedAt: new Date().toISOString(), questions: live.questions, quizAnswers: live.answers, evaluations: live.evals };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'course-export.json' });
    a.click();
    URL.revokeObjectURL(url);
  }
</script>

<svelte:window onkeydown={key} />

{#if !token}
  <main class="gate"><h1>Invite required</h1><p>Open the invite link you were sent.</p></main>
{:else if live.failed}
  <main class="gate"><h1>Invite not accepted</h1><p>The link is invalid or has been changed. Ask the instructor for a new one.</p></main>
{:else if !started}
  <main class="gate">
    <h1>Join the training</h1>
    <form onsubmit={(e) => { e.preventDefault(); if (name.trim()) start(); }}>
      <label>Your name <input bind:value={name} maxlength="60" /></label>
      <button class="button-primary" disabled={!name.trim()}>Join</button>
    </form>
    <p class="note">Your name appears next to your questions. It is stored in this browser.</p>
  </main>
{:else}
  <div class="app">
    <header>
      <span class="status" class:off={!live.online}>{live.online ? 'Connected' : 'Reconnecting'}</span>
      <span class="pos">Page {view + 1} of {pageCount}</span>
      <span class="spacer"></span>

      {#if boss}
        <button class:button-primary={pen} onclick={() => (pen = !pen)}>{pen ? 'Drawing' : 'Draw'}</button>
        <button onclick={exportAll}>Export data</button>
      {:else if !following}
        <button class="button-primary" onclick={rejoin}>Follow instructor</button>
      {/if}
      <button onclick={() => go(view - 1)} disabled={view === 0}>Previous</button>
      <button class="button-primary" onclick={() => go(view + 1)} disabled={view === pageCount - 1}>Next</button>
    </header>

    <div class="body">
      <div class="stage-wrap">
        <div class="stage">
          {#if boss && pen}
            <div class="draw-bar">
              {#each tools as t}
                <button class:button-primary={tool === t.id} onclick={() => (tool = t.id)}>{t.label}</button>
              {/each}
              <div class="sep"></div>
              {#each widths as w}
                <button class:button-primary={strokeWidth === w.w} onclick={() => (strokeWidth = w.w)}>{w.label}</button>
              {/each}
              <div class="sep"></div>
              {#each colors as c}
                <button class="swatch" class:on={color === c} style="--c: {c}" aria-label="Pen colour {c}" onclick={() => (color = c)}></button>
              {/each}
              <div class="sep"></div>
              <button onclick={() => live.undo(view)}>Undo</button>
              <button onclick={() => live.clear(view)}>Clear</button>
            </div>
          {/if}
          <div class="slide">
            {#if view === evalPage}
              <Evaluation {live} />
            {:else}
              {#each slides[view] as part}
                {#if part.kind === 'html'}
                  {@html part.html}
                {:else}
                  <Quiz id={part.id} question={part.question} options={part.options} page={view} {live} />
                {/if}
              {/each}
            {/if}
          </div>
          <Scribble
            strokes={live.strokes[view] ?? []}
            active={boss && pen}
            {color}
            {tool}
            width={strokeWidth}
            onstroke={(s) => live.draw(view, s)}
          />
        </div>
      </div>

      <aside>
        <Questions page={view} {live} />
      </aside>
    </div>
  </div>
{/if}

<style>
  :global(:root) {
    --mark: color-mix(in srgb, var(--accent) 16%, transparent);
  }
  :global(button:disabled) { opacity: 0.45; cursor: default; }

  .gate { max-width: 28rem; margin: 15vh auto; padding: var(--s3); background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); }
  .gate h1 { font-size: 1.9rem; margin-bottom: var(--s2); }
  .gate form { display: flex; gap: var(--s1); align-items: end; max-width: none; margin-bottom: var(--s2); }
  .gate label { flex: 1; margin-bottom: 0; }
  .gate input, .gate button { margin-bottom: 0; }
  .note { color: var(--muted); font-size: 0.88rem; margin: 0; }

  .app { min-height: 100vh; display: flex; flex-direction: column; }
  header { display: flex; flex-wrap: wrap; gap: var(--s1); align-items: center; min-height: 3.75rem; padding: 0.65rem 7.25rem 0.65rem 1.25rem; background: var(--surface); border-bottom: 1px solid var(--border); }
  .spacer { flex: 1; }
  .status, .pos { font-family: var(--mono); font-size: 0.8rem; color: var(--muted); }
  .status::before { content: ''; display: inline-block; width: 0.55rem; height: 0.55rem; border-radius: 50%; background: #1d7a46; margin-right: 0.45rem; }
  .status.off::before { background: #c0392b; }
  header button { margin-bottom: 0; height: 2.1rem; line-height: 2.1rem; padding: 0 0.9rem; }

  .draw-bar {
    position: absolute;
    top: 0.75rem;
    left: 50%;
    transform: translateX(-50%);
    z-index: 5;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
    padding: 0.35rem 0.5rem;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
    max-width: calc(100% - 1.5rem);
  }
  .draw-bar button {
    height: 1.85rem;
    line-height: 1.85rem;
    padding: 0 0.6rem;
    margin: 0;
    font-size: 0.68rem;
  }
  .draw-bar button.swatch {
    width: 1.3rem;
    height: 1.3rem;
    min-height: 0;
    padding: 0;
    margin: 0;
    border-radius: 50%;
    background: var(--c);
    border: 2px solid var(--border);
  }
  .draw-bar button.swatch.on {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
    border-color: var(--surface);
  }
  .sep {
    width: 1px;
    height: 1.25rem;
    background: var(--border);
    margin: 0 0.15rem;
  }

  .body { flex: 1; display: grid; grid-template-columns: minmax(0, 1fr) 22rem; gap: var(--s2); padding: var(--s2); }
  .stage-wrap { display: flex; align-items: flex-start; }
  .stage { position: relative; width: 100%; aspect-ratio: 16 / 9; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); overflow: hidden; }
  .slide { position: absolute; inset: 0; overflow: auto; padding: 2rem 3rem; font-family: var(--sans); font-size: clamp(1rem, 1.5vw, 1.35rem); line-height: 1.6; }
</style>
