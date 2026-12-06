<script lang="ts">
  import type { Stroke, Tool } from './types';
  import getStroke from 'perfect-freehand';
  import rough from 'roughjs';

  let { strokes, active, color, tool = 'pen', width = 0.004, onstroke }: {
    strokes: Stroke[];
    active: boolean;
    color: string;
    tool?: Tool;
    width?: number;
    onstroke: (s: Stroke) => void;
  } = $props();

  let canvas: HTMLCanvasElement;
  let live: number[] | null = null;
  let liveSeed = 1;
  let editing = $state<{ x: number; y: number; value: string } | null>(null);
  let textEl = $state<HTMLTextAreaElement | null>(null);

  const isShape = (t: Tool) => t !== 'pen' && t !== 'highlighter' && t !== 'text';

  function commitText() {
    if (!editing) return;
    const { x, y, value } = editing;
    editing = null;
    const trimmed = value.trim();
    if (trimmed) {
      onstroke({ k: 'text', c: color, w: width, p: [x, y], text: trimmed });
    }
  }

  $effect(() => {
    if (!active) commitText();
  });

  function paint(s: Stroke) {
    const ctx = canvas.getContext('2d')!;
    const W = canvas.width, H = canvas.height;
    const kind: Tool = s.k ?? 'pen';
    const p = s.p;
    if (p.length < 2) return;

    if (kind === 'text') {
      if (!s.text || p.length < 2) return;
      const size = Math.max(14, s.w * W * 6.5);
      ctx.save();
      ctx.fillStyle = s.c;
      ctx.font = `600 ${size}px Raleway, system-ui, sans-serif`;
      ctx.textBaseline = 'top';
      const lines = s.text.split('\n');
      for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], p[0] * W, p[1] * H + i * size * 1.25);
      }
      ctx.restore();
    } else if (kind === 'pen' || kind === 'highlighter') {
      const pts = [];
      for (let i = 0; i < p.length; i += 2) {
        pts.push([p[i] * W, p[i + 1] * H]);
      }
      if (pts.length === 1) {
        pts.push([pts[0][0] + 0.1, pts[0][1]]);
      }
      const strokeOpts = {
        size: Math.max(2, s.w * W * (kind === 'highlighter' ? 3.5 : 1.6)),
        thinning: kind === 'highlighter' ? 0.1 : 0.55,
        smoothing: 0.5,
        streamline: 0.5,
        simulatePressure: true
      };
      const outlinePts = getStroke(pts, strokeOpts);
      if (outlinePts.length === 0) return;

      ctx.save();
      ctx.fillStyle = s.c;
      if (kind === 'highlighter') {
        ctx.globalAlpha = 0.3;
      }
      ctx.beginPath();
      ctx.moveTo(outlinePts[0][0], outlinePts[0][1]);
      for (let i = 1; i < outlinePts.length; i++) {
        const p0 = outlinePts[i - 1];
        const p1 = outlinePts[i];
        const midX = (p0[0] + p1[0]) / 2;
        const midY = (p0[1] + p1[1]) / 2;
        ctx.quadraticCurveTo(p0[0], p0[1], midX, midY);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      if (p.length < 4) return;
      const [x1, y1, x2, y2] = [p[0] * W, p[1] * H, p[2] * W, p[3] * H];
      const rc = rough.canvas(canvas);
      const opts = { stroke: s.c, strokeWidth: Math.max(1.5, s.w * W), roughness: 1.4, bowing: 1.2, seed: s.seed ?? 1 };

      if (kind === 'rect') {
        rc.rectangle(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y1 - y2), opts);
      } else if (kind === 'ellipse') {
        rc.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1), Math.abs(y1 - y2), opts);
      } else if (kind === 'line') {
        rc.line(x1, y1, x2, y2, opts);
      } else if (kind === 'arrow') {
        rc.line(x1, y1, x2, y2, opts);
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const head = Math.min(Math.max(12, opts.strokeWidth * 4.5), Math.hypot(x2 - x1, y2 - y1) * 0.45);
        rc.line(x2, y2, x2 - head * Math.cos(angle - 0.45), y2 - head * Math.sin(angle - 0.45), { ...opts, roughness: 1.0, seed: (s.seed ?? 1) + 1 });
        rc.line(x2, y2, x2 - head * Math.cos(angle + 0.45), y2 - head * Math.sin(angle + 0.45), { ...opts, roughness: 1.0, seed: (s.seed ?? 1) + 2 });
      }
    }
  }

  function redraw() {
    if (!canvas) return;
    canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height);
    for (const s of strokes ?? []) paint(s);
    if (live && live.length >= 2) {
      paint({ k: tool, c: color, w: width, p: live, seed: liveSeed });
    }
  }

  $effect(() => { redraw(); });

  $effect(() => {
    const ro = new ResizeObserver(() => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      redraw();
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  });

  function pt(e: PointerEvent): [number, number] {
    const r = canvas.getBoundingClientRect();
    return [
      Math.round(((e.clientX - r.left) / r.width) * 10000) / 10000,
      Math.round(((e.clientY - r.top) / r.height) * 10000) / 10000
    ];
  }

  function down(e: PointerEvent) {
    if (!active) return;
    if (tool === 'text') {
      e.preventDefault();
      if (editing) commitText();
      const [x, y] = pt(e);
      editing = { x, y, value: '' };
      queueMicrotask(() => textEl?.focus());
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    liveSeed = Math.floor(Math.random() * 2_000_000_000) + 1;
    const [x, y] = pt(e);
    if (isShape(tool)) {
      live = [x, y, x, y];
    } else {
      live = [x, y];
    }
  }

  function move(e: PointerEvent) {
    if (!live) return;
    const [x, y] = pt(e);
    if (isShape(tool)) {
      let nx = x;
      let ny = y;
      if (e.shiftKey) {
        const W = canvas.width, H = canvas.height;
        const x1 = live[0] * W;
        const y1 = live[1] * H;
        let px = x * W;
        let py = y * H;
        if (tool === 'rect' || tool === 'ellipse') {
          const dx = px - x1;
          const dy = py - y1;
          const sz = Math.max(Math.abs(dx), Math.abs(dy));
          px = x1 + Math.sign(dx || 1) * sz;
          py = y1 + Math.sign(dy || 1) * sz;
        } else if (tool === 'line' || tool === 'arrow') {
          const dx = px - x1;
          const dy = py - y1;
          const angle = Math.atan2(dy, dx);
          const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
          const dist = Math.hypot(dx, dy);
          px = x1 + dist * Math.cos(snapped);
          py = y1 + dist * Math.sin(snapped);
        }
        nx = Math.round((px / W) * 10000) / 10000;
        ny = Math.round((py / H) * 10000) / 10000;
      }
      live = [live[0], live[1], nx, ny];
    } else {
      const n = live.length;
      if (Math.hypot(x - live[n - 2], y - live[n - 1]) >= 0.002) {
        live.push(x, y);
      }
    }
    redraw();
  }

  function up() {
    if (!live) return;
    if (isShape(tool)) {
      if (live.length < 4 || Math.hypot((live[2] - live[0]) * canvas.width, (live[3] - live[1]) * canvas.height) < 5) {
        live = null;
        redraw();
        return;
      }
    } else {
      if (live.length > 4000) live = live.slice(0, 4000);
    }
    const s: Stroke = { k: tool, c: color, w: width, p: live, seed: liveSeed };
    live = null;
    onstroke(s);
  }
</script>

<canvas
  bind:this={canvas}
  class:active
  class:text-mode={active && tool === 'text'}
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
></canvas>

{#if editing}
  <textarea
    bind:this={textEl}
    class="text-input"
    rows="1"
    maxlength="500"
    placeholder="Type…"
    bind:value={editing.value}
    style="left: {editing.x * 100}%; top: {editing.y * 100}%; color: {color}; font-size: {Math.max(14, width * (canvas?.clientWidth || 1000) * 6.5)}px;"
    onblur={commitText}
    onkeydown={(e) => {
      if (e.key === 'Escape') { e.stopPropagation(); editing = null; }
      else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commitText(); }
    }}
  ></textarea>
{/if}

<style>
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; touch-action: none; }
  canvas.active { pointer-events: auto; cursor: crosshair; }
  canvas.text-mode { cursor: text; }
  .text-input {
    position: absolute; z-index: 6; min-width: 6rem; max-width: 60%; padding: 0; margin: 0; border: 1px dashed var(--accent); border-radius: 2px; background: color-mix(in srgb, var(--surface) 75%, transparent); font-family: Raleway, system-ui, sans-serif; font-weight: 600; line-height: 1.25; resize: none; overflow: hidden; outline: none; min-height: 0; width: auto;
  }
</style>
