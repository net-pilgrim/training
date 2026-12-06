export type Role = 'instructor' | 'pupil';
export type Tool = 'pen' | 'highlighter' | 'arrow' | 'rect' | 'ellipse' | 'line' | 'text';
export type Stroke = { k?: Tool; c: string; w: number; p: number[]; seed?: number; text?: string };
export type Question = { id: number; page: number; name: string; text: string; answer: string | null };
export type EvalRow = { name: string; clarity: number; pace: number; useful: number; comment: string };
export type AnswerRow = { quiz: string; name: string; choice: number };
export type Tallies = Record<string, Record<number, number>>;
