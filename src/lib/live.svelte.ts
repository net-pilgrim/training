import type { AnswerRow, EvalRow, Question, Role, Stroke, Tallies } from './types';

export class Live {
  role = $state<Role | null>(null);
  page = $state(0);
  online = $state(false);
  failed = $state(false);
  questions = $state<Question[]>([]);
  strokes = $state<Record<number, Stroke[]>>({});
  mine = $state<Record<string, number>>({});
  tallies = $state<Tallies>({});
  evals = $state<EvalRow[]>([]);
  answers = $state<AnswerRow[]>([]);
  evalSent = $state(false);

  private ws?: WebSocket;
  private everOpened = false;
  private misses = 0;

  connect(token: string, uid: string, name: string) {
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    const open = () => {
      const ws = new WebSocket(`${scheme}://${location.host}/ws?${new URLSearchParams({ t: token, uid, name })}`);
      ws.onopen = () => { this.online = true; this.everOpened = true; this.misses = 0; };
      ws.onmessage = (e) => this.handle(JSON.parse(e.data));
      ws.onclose = () => {
        this.online = false;
        // A link that never connects is almost certainly invalid; do not hammer the server.
        if (!this.everOpened && ++this.misses >= 3) { this.failed = true; return; }
        setTimeout(open, 2000);
      };
      this.ws = ws;
    };
    open();
  }

  send(msg: object) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  // Instructor actions
  goto(page: number) { this.page = page; this.send({ t: 'page', page }); }
  draw(page: number, s: Stroke) { (this.strokes[page] ??= []).push(s); this.send({ t: 'stroke', page, s }); }
  undo(page: number) { this.strokes[page]?.pop(); this.send({ t: 'undo', page }); }
  clear(page: number) { this.strokes[page] = []; this.send({ t: 'clear', page }); }
  reply(id: number, text: string) { this.send({ t: 'reply', id, text }); }

  // Pupil actions
  ask(page: number, text: string) { this.send({ t: 'ask', page, text }); }
  submitQuiz(quiz: string, page: number, choice: number) { this.send({ t: 'quiz', quiz, page, choice }); }
  submitEval(v: { clarity: number; pace: number; useful: number; comment: string }) { this.send({ t: 'eval', ...v }); }

  private handle(m: any) {
    switch (m.t) {
      case 'init':
        this.role = m.role; this.page = m.page; this.questions = m.questions; this.strokes = m.strokes;
        this.mine = m.mine; this.tallies = m.tallies ?? {}; this.evals = m.evals ?? []; this.answers = m.answers ?? [];
        break;
      case 'page': this.page = m.page; break;
      case 'question': this.questions.push(m.q); break;
      case 'reply': { const q = this.questions.find((x) => x.id === m.id); if (q) q.answer = m.answer; break; }
      case 'mine': this.mine[m.quiz] = m.choice; break;
      case 'answer': this.answers.push(m.row); break;
      case 'tallies': this.tallies = m.tallies; break;
      case 'stroke': (this.strokes[m.page] ??= []).push(m.s); break;
      case 'undo': this.strokes[m.page]?.pop(); break;
      case 'clear': this.strokes[m.page] = []; break;
      case 'eval': {
        const { name, clarity, pace, useful, comment } = m;
        const i = this.evals.findIndex((e) => e.name === name);
        const row = { name, clarity, pace, useful, comment };
        if (i >= 0) this.evals[i] = row; else this.evals.push(row);
        break;
      }
      case 'evalOk': this.evalSent = true; break;
    }
  }
}
