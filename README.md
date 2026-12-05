# Live training (SvelteKit + Cloudflare Worker)

Markdown slides, an instructor pen layer, per-page questions and answers, individual quizzes,
a final evaluation. One Worker serves the static build and a WebSocket; one Durable Object
(SQLite) per course holds the shared state.

## Run locally
    npm install
    cp .dev.vars.example .dev.vars        # set SECRET
    npm run preview                       # build + wrangler dev on :8787
    SECRET=<same> npm run mint -- demo http://localhost:8787

The mint command prints an instructor link and a pupil link.

## Deploy
    npx wrangler login
    npx wrangler secret put SECRET
    npm run deploy
    SECRET=<same> npm run mint -- <course-id> https://<your>.workers.dev

## Lifecycle
1. Deploy, mint links, run the course.
2. Click "Export data" on the instructor page: questions with answers, per-pupil quiz answers, evaluations (JSON).
3. After the retention period: `npx wrangler delete`. Confirm in the Cloudflare dashboard that the Worker and its
   Durable Object data are gone; I have not tested what `delete` removes.

## Authoring
- One file per slide in `src/slides/`, ordered by file name. The evaluation page is appended automatically.
- Quiz block inside a slide:

      ```quiz
      id: q1
      Question text?
      - option one
      - option two
      ```
  Quiz ids must be unique across the whole course.

## What it does not do (yet)
- No grading. Correct answers are not stored; the instructor sees tallies per option.
- Pupils are identified by the name they type plus a random id kept in localStorage.
  A forwarded pupil link is a forwarded invite. Fine for training, not for exams.
- No rate limiting beyond size caps. Add Cloudflare rate limiting if the link leaks.
- Names and questions are personal data. If you teach in the EU, tell participants and delete the course data afterwards.
- Pupils cannot draw. Only the instructor's strokes are shared.
- Vite dev server (`npm run dev`) needs `npm run dev:worker` in a second terminal.

## Verified
`vite build`, `svelte-check` (0 errors), `tsc` on the Worker, and a WebSocket smoke test against
`wrangler dev`: forged token rejected, pupil page-turn ignored, second quiz attempt ignored,
pupil strokes ignored, state restored on reconnect.
Not verified: a real deployment, and behaviour under load.
