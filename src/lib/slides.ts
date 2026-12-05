import { marked } from 'marked';

// One Markdown file per slide, ordered by file name (01-intro.md, 02-...).
const files = import.meta.glob('/src/slides/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const sources = Object.keys(files).sort().map((k) => files[k]);

export type Part =
  | { kind: 'html'; html: string }
  | { kind: 'quiz'; id: string; question: string; options: string[] };

// A quiz is a fenced block inside a slide:
//   ```quiz
//   id: q1
//   Question text?
//   - option one
//   - option two
//   ```
function parse(src: string): Part[] {
  const out: Part[] = [];
  let last = 0;
  for (const m of src.matchAll(/```quiz\n([\s\S]*?)```/g)) {
    out.push({ kind: 'html', html: marked.parse(src.slice(last, m.index), { async: false }) as string });
    const lines = m[1].split('\n').map((l) => l.trim()).filter(Boolean);
    const id = (lines.find((l) => l.startsWith('id:')) ?? '').slice(3).trim();
    const options = lines.filter((l) => l.startsWith('- ')).map((l) => l.slice(2));
    const question = lines.filter((l) => !l.startsWith('id:') && !l.startsWith('- ')).join(' ');
    if (id && options.length >= 2) out.push({ kind: 'quiz', id, question, options });
    last = (m.index ?? 0) + m[0].length;
  }
  out.push({ kind: 'html', html: marked.parse(src.slice(last), { async: false }) as string });
  return out;
}

export const slides: Part[][] = sources.map(parse);
// The evaluation form is appended as the final page.
export const evalPage = slides.length;
export const pageCount = slides.length + 1;
