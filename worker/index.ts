import { DurableObject } from 'cloudflare:workers';

export interface Env {
  COURSE: DurableObjectNamespace<Course>;
  ASSETS: Fetcher;
  SECRET: string;
}

type Role = 'instructor' | 'pupil';
type Who = { role: Role; uid: string; name: string };

const enc = new TextEncoder();
const b64url = (buf: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function sign(secret: string, payload: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(payload)));
}

// Invite token: "<role>.<course>.<signature>". Minted offline with scripts/mint.mjs.
async function verify(token: string, secret: string): Promise<{ role: Role; course: string } | null> {
  const [role, course, sig] = token.split('.');
  if ((role !== 'instructor' && role !== 'pupil') || !/^[a-z0-9-]{1,40}$/.test(course ?? '') || !sig) return null;
  const expected = await sign(secret, `${role}.${course}`);
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0 ? { role, course } : null;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname !== '/ws') return env.ASSETS.fetch(req);

    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
    const claim = await verify(url.searchParams.get('t') ?? '', env.SECRET);
    if (!claim) return new Response('Invalid invite', { status: 403 });

    // The role header is set here, after verification; a client cannot supply its own.
    const headers = new Headers(req.headers);
    headers.set('x-role', claim.role);
    return env.COURSE.getByName(claim.course).fetch(new Request(req, { headers }));
  }
};

const clip = (s: unknown, n: number) => String(s ?? '').slice(0, n);
const num = (v: unknown, lo: number, hi: number, d = 0) => {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

export class Course extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
        CREATE TABLE IF NOT EXISTS questions (
          id INTEGER PRIMARY KEY AUTOINCREMENT, page INTEGER, uid TEXT, name TEXT,
          text TEXT, answer TEXT, ts INTEGER);
        CREATE TABLE IF NOT EXISTS answers (
          quiz TEXT, uid TEXT, name TEXT, page INTEGER, choice INTEGER, ts INTEGER,
          PRIMARY KEY (quiz, uid));
        CREATE TABLE IF NOT EXISTS strokes (
          id INTEGER PRIMARY KEY AUTOINCREMENT, page INTEGER, data TEXT);
        CREATE TABLE IF NOT EXISTS evals (
          uid TEXT PRIMARY KEY, name TEXT, data TEXT, ts INTEGER);
      `);
    });
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const who: Who = {
      role: req.headers.get('x-role') === 'instructor' ? 'instructor' : 'pupil',
      uid: clip(url.searchParams.get('uid'), 64) || crypto.randomUUID(),
      name: clip(url.searchParams.get('name'), 60) || 'Anonymous'
    };
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server); // hibernation API: idle sockets cost no duration
    server.serializeAttachment(who);
    server.send(JSON.stringify(this.snapshot(who)));
    return new Response(null, { status: 101, webSocket: client });
  }

  private page(): number {
    const r = this.sql.exec(`SELECT v FROM meta WHERE k='page'`).toArray()[0];
    return r ? Number(r.v) : 0;
  }

  private snapshot(who: Who) {
    const questions = this.sql.exec(`SELECT id, page, name, text, answer FROM questions ORDER BY id`).toArray();
    const strokes: Record<number, unknown[]> = {};
    for (const r of this.sql.exec(`SELECT page, data FROM strokes ORDER BY id`)) {
      (strokes[Number(r.page)] ??= []).push(JSON.parse(String(r.data)));
    }
    const mine: Record<string, number> = {};
    for (const r of this.sql.exec(`SELECT quiz, choice FROM answers WHERE uid=?`, who.uid)) mine[String(r.quiz)] = Number(r.choice);

    const snap: Record<string, unknown> = { t: 'init', role: who.role, page: this.page(), questions, strokes, mine };
    if (who.role === 'instructor') {
      snap.tallies = this.tallies();
      snap.answers = this.sql.exec(`SELECT quiz, name, choice FROM answers ORDER BY ts`).toArray();
      snap.evals = this.sql.exec(`SELECT name, data FROM evals`).toArray().map((r) => ({ name: r.name, ...JSON.parse(String(r.data)) }));
    }
    return snap;
  }

  private tallies() {
    const out: Record<string, Record<number, number>> = {};
    for (const r of this.sql.exec(`SELECT quiz, choice, COUNT(*) AS n FROM answers GROUP BY quiz, choice`)) {
      (out[String(r.quiz)] ??= {})[Number(r.choice)] = Number(r.n);
    }
    return out;
  }

  private broadcast(msg: unknown, opts: { only?: Role; except?: WebSocket } = {}) {
    const data = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === opts.except) continue;
      if (opts.only && (ws.deserializeAttachment() as Who).role !== opts.only) continue;
      ws.send(data);
    }
  }

  webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > 64_000) return;
    const who = ws.deserializeAttachment() as Who;
    let m: any;
    try { m = JSON.parse(raw); } catch { return; }
    const boss = who.role === 'instructor';

    switch (m.t) {
      case 'page': {
        if (!boss) return;
        const page = num(m.page, 0, 500);
        this.sql.exec(`INSERT OR REPLACE INTO meta VALUES ('page', ?)`, String(page));
        this.broadcast({ t: 'page', page });
        break;
      }
      case 'ask': {
        const text = clip(m.text, 1000).trim();
        if (!text) return;
        const page = num(m.page, 0, 500);
        const id = Number(this.sql.exec(
          `INSERT INTO questions (page, uid, name, text, answer, ts) VALUES (?,?,?,?,NULL,?) RETURNING id`,
          page, who.uid, who.name, text, Date.now()).one().id);
        this.broadcast({ t: 'question', q: { id, page, name: who.name, text, answer: null } });
        break;
      }
      case 'reply': {
        if (!boss) return;
        const text = clip(m.text, 2000).trim();
        const id = num(m.id, 0, 1e9);
        if (!text) return;
        this.sql.exec(`UPDATE questions SET answer=? WHERE id=?`, text, id);
        this.broadcast({ t: 'reply', id, answer: text });
        break;
      }
      case 'quiz': {
        if (boss) return;
        const quiz = clip(m.quiz, 40);
        const choice = num(m.choice, 0, 20);
        if (!quiz) return;
        // One submission per pupil: later attempts are ignored by the primary key.
        const res = this.sql.exec(
          `INSERT OR IGNORE INTO answers (quiz, uid, name, page, choice, ts) VALUES (?,?,?,?,?,?)`,
          quiz, who.uid, who.name, num(m.page, 0, 500), choice, Date.now());
        if (res.rowsWritten > 0) {
          ws.send(JSON.stringify({ t: 'mine', quiz, choice }));
          this.broadcast({ t: 'tallies', tallies: this.tallies() }, { only: 'instructor' });
          this.broadcast({ t: 'answer', row: { quiz, name: who.name, choice } }, { only: 'instructor' });
        }
        break;
      }
const TOOLS = new Set(['pen', 'highlighter', 'arrow', 'rect', 'ellipse', 'line', 'text']);

      case 'stroke': {
        if (!boss || !Array.isArray(m.s?.p) || m.s.p.length > 4000) return;
        const k = TOOLS.has(m.s.k) ? m.s.k : 'pen';
        const seed = num(m.s.seed, 1, 2_147_483_647, 1);
        let s: any = { k, c: clip(m.s.c, 16), w: Math.min(0.05, Number(m.s.w) || 0.004), p: m.s.p.map(Number), seed };
        if (k === 'text') {
          const text = clip(m.s.text, 500).trim();
          if (!text) return;
          s.text = text;
        }
        const page = num(m.page, 0, 500);
        this.sql.exec(`INSERT INTO strokes (page, data) VALUES (?, ?)`, page, JSON.stringify(s));
        this.broadcast({ t: 'stroke', page, s }, { except: ws });
        break;
      }
      case 'undo': {
        if (!boss) return;
        const page = num(m.page, 0, 500);
        this.sql.exec(`DELETE FROM strokes WHERE id = (SELECT MAX(id) FROM strokes WHERE page=?)`, page);
        this.broadcast({ t: 'undo', page });
        break;
      }
      case 'clear': {
        if (!boss) return;
        const page = num(m.page, 0, 500);
        this.sql.exec(`DELETE FROM strokes WHERE page=?`, page);
        this.broadcast({ t: 'clear', page });
        break;
      }
      case 'eval': {
        if (boss) return;
        const data = {
          clarity: num(m.clarity, 1, 5, 3), pace: num(m.pace, 1, 5, 3), useful: num(m.useful, 1, 5, 3),
          comment: clip(m.comment, 2000)
        };
        this.sql.exec(`INSERT OR REPLACE INTO evals VALUES (?,?,?,?)`, who.uid, who.name, JSON.stringify(data), Date.now());
        this.broadcast({ t: 'eval', uid: who.uid, name: who.name, ...data }, { only: 'instructor' });
        ws.send(JSON.stringify({ t: 'evalOk' }));
        break;
      }
    }
  }

  webSocketClose(ws: WebSocket, code: number) {
    ws.close(code);
  }
}
