import { judgeHeader, parseCheck, type HeaderTarget } from '../sim/header';
import type { MisconceptionId, Objective } from '../sim/types';

// The A3 pre and post test: two parallel forms of ten items each, from
// docs/A3_test_forms.md. Half of the learners get Form A first and Form B
// after practice; the other half get the opposite order. CI runs every item
// on OpenJDK (scripts/verify-java.ts) to check the answer keys.

export type FormId = 'A' | 'B';
export type ItemKind = 'count' | 'output' | 'final' | 'header';

export interface TestItem {
  id: string;
  form: FormId;
  n: number;
  kind: ItemKind;
  question: string;
  /** Java exactly as the learner sees it. Header items have a ________ blank for the check. */
  code: string;
  objectives: Objective[];
  /** the canonical correct answer, as shown in the answer key */
  answer: string;
  /** header items: the check is right when it runs the body with exactly these values */
  header?: HeaderTarget & { accept: string[] };
  /** wrong answers that carry a misconception's signature (analysis only; never shown during the test) */
  signatures: { answer: string; misconception: MisconceptionId | null; note: string }[];
}

export const CONFIDENCE = [
  { value: 1, label: 'I guessed' },
  { value: 2, label: 'Not sure' },
  { value: 3, label: 'Fairly sure' },
  { value: 4, label: 'Certain' },
] as const;

const hi = (start: number, op: string, bound: number) => `for (int i = ${start}; i ${op} ${bound}; i++) {\n    System.out.println("hi");\n}`;
const prints = (start: number, op: string, bound: number) => `for (int i = ${start}; i ${op} ${bound}; i++) {\n    System.out.print(i + " ");\n}`;
const stars = (bound: number, upd: string) => `for (int i = 0; i < ${bound}; ${upd}) {\n    System.out.print("*");\n}`;
const total = (init: number, start: number, op: string) => `int total = ${init};\nfor (int i = ${start}; i ${op} ${start}; i++) {\n    total = total + i;\n}\nSystem.out.println(total);`;
const blank = (start: number, upd: string) => `for (int i = ${start}; ________; ${upd}) {\n    System.out.print(i + " ");\n}`;

const Q_COUNT = 'How many times does the body run?';
const Q_PRINT = 'What does this print?';
const Q_FINAL = 'The loop ends when a check is false. What is the value of `i` in that last check?';
const qHeader = (vals: number[]) => `Fill in the check so the body runs with \`i\` = ${vals.join(', ')} and then stops.`;

export const TESTS: Record<FormId, TestItem[]> = {
  A: [
    { id: 'A1', form: 'A', n: 1, kind: 'count', question: Q_COUNT, code: hi(0, '<', 6), objectives: ['LO2'], answer: '6', signatures: [{ answer: '7', misconception: 'M2', note: 'counts as if the check were <=' }] },
    {
      id: 'A2',
      form: 'A',
      n: 2,
      kind: 'count',
      question: Q_COUNT,
      code: hi(2, '<', 6),
      objectives: ['LO2'],
      answer: '4',
      signatures: [
        { answer: '6', misconception: 'M1', note: 'read off the bound' },
        { answer: '5', misconception: 'M2', note: 'counts as if the check were <=' },
      ],
    },
    {
      id: 'A3',
      form: 'A',
      n: 3,
      kind: 'output',
      question: Q_PRINT,
      code: prints(1, '<', 4),
      objectives: ['LO3', 'LO1'],
      answer: '1 2 3',
      signatures: [
        { answer: '1 2 3 4', misconception: 'M2', note: 'lets the bound through' },
        { answer: '2 3 4', misconception: 'M3', note: 'update before the body' },
      ],
    },
    {
      id: 'A4',
      form: 'A',
      n: 4,
      kind: 'output',
      question: Q_PRINT,
      code: prints(1, '<=', 4),
      objectives: ['LO3', 'LO1'],
      answer: '1 2 3 4',
      signatures: [
        { answer: '1 2 3', misconception: 'M2', note: 'treats <= like <' },
        { answer: '2 3 4 5', misconception: 'M3', note: 'update before the body' },
      ],
    },
    { id: 'A5', form: 'A', n: 5, kind: 'final', question: Q_FINAL, code: stars(5, 'i++'), objectives: ['LO3'], answer: '5', signatures: [{ answer: '4', misconception: 'M4', note: 'last value the body used' }] },
    {
      id: 'A6',
      form: 'A',
      n: 6,
      kind: 'final',
      question: Q_FINAL,
      code: stars(5, 'i += 2'),
      objectives: ['LO3'],
      answer: '6',
      signatures: [
        { answer: '4', misconception: 'M4', note: 'last value the body used' },
        { answer: '5', misconception: 'M4', note: 'stops at the bound' },
      ],
    },
    {
      id: 'A7',
      form: 'A',
      n: 7,
      kind: 'output',
      question: Q_PRINT,
      code: total(10, 5, '<'),
      objectives: ['LO4', 'LO2'],
      answer: '10',
      signatures: [
        { answer: '15', misconception: 'M5', note: 'assumes one pass' },
        { answer: '16', misconception: 'M5', note: 'one pass, with the update first (M3 too)' },
      ],
    },
    {
      id: 'A8',
      form: 'A',
      n: 8,
      kind: 'output',
      question: Q_PRINT,
      code: total(10, 5, '<='),
      objectives: ['LO4', 'LO1'],
      answer: '15',
      signatures: [
        { answer: '10', misconception: 'M2', note: 'treats <= like <' },
        { answer: '16', misconception: 'M3', note: 'update before the body' },
      ],
    },
    {
      id: 'A9',
      form: 'A',
      n: 9,
      kind: 'header',
      question: qHeader([0, 1, 2, 3, 4]),
      code: blank(0, 'i++'),
      objectives: ['LO5'],
      answer: 'i < 5',
      header: { v: 'i', start: 0, update: { kind: 'inc' }, values: [0, 1, 2, 3, 4], accept: ['i < 5', 'i <= 4', 'i != 5'] },
      signatures: [
        { answer: 'i <= 5', misconception: 'M2', note: 'one pass extra' },
        { answer: 'i < 4', misconception: 'M2', note: 'one pass short' },
      ],
    },
    {
      id: 'A10',
      form: 'A',
      n: 10,
      kind: 'header',
      question: qHeader([2, 5, 8]),
      code: blank(2, 'i += 3'),
      objectives: ['LO5'],
      answer: 'i <= 8',
      header: { v: 'i', start: 2, update: { kind: 'add', by: 3 }, values: [2, 5, 8], accept: ['i <= 8', 'i < 9', 'i < 10', 'i < 11', 'i <= 9', 'i <= 10', 'i != 11'] },
      signatures: [
        { answer: 'i < 8', misconception: 'M2', note: 'stops after 5' },
        { answer: 'i <= 11', misconception: 'M2', note: 'runs with 11' },
      ],
    },
  ],
  B: [
    { id: 'B1', form: 'B', n: 1, kind: 'count', question: Q_COUNT, code: hi(0, '<', 7), objectives: ['LO2'], answer: '7', signatures: [{ answer: '8', misconception: 'M2', note: 'counts as if the check were <=' }] },
    {
      id: 'B2',
      form: 'B',
      n: 2,
      kind: 'count',
      question: Q_COUNT,
      code: hi(3, '<', 7),
      objectives: ['LO2'],
      answer: '4',
      signatures: [
        { answer: '7', misconception: 'M1', note: 'read off the bound' },
        { answer: '5', misconception: 'M2', note: 'counts as if the check were <=' },
      ],
    },
    {
      id: 'B3',
      form: 'B',
      n: 3,
      kind: 'output',
      question: Q_PRINT,
      code: prints(2, '<', 5),
      objectives: ['LO3', 'LO1'],
      answer: '2 3 4',
      signatures: [
        { answer: '2 3 4 5', misconception: 'M2', note: 'lets the bound through' },
        { answer: '3 4 5', misconception: 'M3', note: 'update before the body' },
      ],
    },
    {
      id: 'B4',
      form: 'B',
      n: 4,
      kind: 'output',
      question: Q_PRINT,
      code: prints(2, '<=', 5),
      objectives: ['LO3', 'LO1'],
      answer: '2 3 4 5',
      signatures: [
        { answer: '2 3 4', misconception: 'M2', note: 'treats <= like <' },
        { answer: '3 4 5 6', misconception: 'M3', note: 'update before the body' },
      ],
    },
    { id: 'B5', form: 'B', n: 5, kind: 'final', question: Q_FINAL, code: stars(8, 'i++'), objectives: ['LO3'], answer: '8', signatures: [{ answer: '7', misconception: 'M4', note: 'last value the body used' }] },
    {
      id: 'B6',
      form: 'B',
      n: 6,
      kind: 'final',
      question: Q_FINAL,
      code: stars(8, 'i += 3'),
      objectives: ['LO3'],
      answer: '9',
      signatures: [
        { answer: '6', misconception: 'M4', note: 'last value the body used' },
        { answer: '8', misconception: 'M4', note: 'stops at the bound' },
      ],
    },
    {
      id: 'B7',
      form: 'B',
      n: 7,
      kind: 'output',
      question: Q_PRINT,
      code: total(20, 6, '<'),
      objectives: ['LO4', 'LO2'],
      answer: '20',
      signatures: [
        { answer: '26', misconception: 'M5', note: 'assumes one pass' },
        { answer: '27', misconception: 'M5', note: 'one pass, with the update first (M3 too)' },
      ],
    },
    {
      id: 'B8',
      form: 'B',
      n: 8,
      kind: 'output',
      question: Q_PRINT,
      code: total(20, 6, '<='),
      objectives: ['LO4', 'LO1'],
      answer: '26',
      signatures: [
        { answer: '20', misconception: 'M2', note: 'treats <= like <' },
        { answer: '27', misconception: 'M3', note: 'update before the body' },
      ],
    },
    {
      id: 'B9',
      form: 'B',
      n: 9,
      kind: 'header',
      question: qHeader([1, 2, 3, 4, 5, 6]),
      code: blank(1, 'i++'),
      objectives: ['LO5'],
      answer: 'i < 7',
      header: { v: 'i', start: 1, update: { kind: 'inc' }, values: [1, 2, 3, 4, 5, 6], accept: ['i < 7', 'i <= 6', 'i != 7'] },
      signatures: [
        { answer: 'i < 6', misconception: 'M2', note: 'one pass short' },
        { answer: 'i <= 7', misconception: 'M2', note: 'one pass extra' },
      ],
    },
    {
      id: 'B10',
      form: 'B',
      n: 10,
      kind: 'header',
      question: qHeader([1, 5, 9]),
      code: blank(1, 'i += 4'),
      objectives: ['LO5'],
      answer: 'i <= 9',
      header: { v: 'i', start: 1, update: { kind: 'add', by: 4 }, values: [1, 5, 9], accept: ['i <= 9', 'i < 10', 'i < 11', 'i < 12', 'i < 13', 'i <= 10', 'i <= 11', 'i <= 12', 'i != 13'] },
      signatures: [
        { answer: 'i < 9', misconception: 'M2', note: 'stops after 5' },
        { answer: 'i <= 13', misconception: 'M2', note: 'runs with 13' },
      ],
    },
  ],
};

export const ALL_ITEMS: TestItem[] = [...TESTS.A, ...TESTS.B];
export const itemById = (id: string) => ALL_ITEMS.find((x) => x.id === id);

export const normOutput = (x: string) => x.trim().replace(/\s+/g, ' ');

/** The answer field a learner fills in for this item. */
export const answerKind = (it: TestItem): 'number' | 'text' => (it.kind === 'count' || it.kind === 'final' ? 'number' : 'text');

/** Is a header answer readable as a check? Returns the error to show, or null. (Format only: never says whether it is right.) */
export function formatProblem(it: TestItem, raw: string): string | null {
  if (it.kind !== 'header' || !it.header) return null;
  const p = parseCheck(raw, it.header.v);
  return 'error' in p ? p.error : null;
}

export interface ItemScore {
  correct: boolean;
  /** misconception signature of a wrong answer, when it has one */
  misconception: MisconceptionId | null;
  /** the learner's answer as scored (header checks normalized) */
  scored: string;
}

export function scoreItem(it: TestItem, raw: string | null): ItemScore {
  if (raw === null || raw.trim() === '') return { correct: false, misconception: null, scored: '' };
  if (it.kind === 'header' && it.header) {
    const p = parseCheck(raw, it.header.v);
    if ('error' in p) return { correct: false, misconception: null, scored: raw.trim() };
    const v = judgeHeader(it.header, p);
    if (v.correct) return { correct: true, misconception: null, scored: p.text };
    const sig = it.signatures.find((s) => s.answer === p.text);
    return { correct: false, misconception: sig?.misconception ?? v.misconception, scored: p.text };
  }
  const given = it.kind === 'output' ? normOutput(raw) : String(parseInt(raw, 10));
  if (given === normOutput(it.answer)) return { correct: true, misconception: null, scored: given };
  const sig = it.signatures.find((s) => normOutput(s.answer) === given);
  return { correct: false, misconception: sig?.misconception ?? null, scored: given };
}

export interface TestScore {
  right: number;
  total: number;
  byObjective: Record<Objective, { right: number; total: number }>;
}

/** Score a whole form. LO1 is read from the misconception signatures, so it is not in byObjective. */
export function scoreForm(form: FormId, answers: Record<string, { answer: string | null } | undefined>): TestScore {
  const by = { LO1: { right: 0, total: 0 }, LO2: { right: 0, total: 0 }, LO3: { right: 0, total: 0 }, LO4: { right: 0, total: 0 }, LO5: { right: 0, total: 0 } } as TestScore['byObjective'];
  let right = 0;
  for (const it of TESTS[form]) {
    const s = scoreItem(it, answers[it.id]?.answer ?? null);
    if (s.correct) right++;
    for (const o of it.objectives) {
      if (o === 'LO1') continue;
      by[o].total++;
      if (s.correct) by[o].right++;
    }
  }
  return { right, total: TESTS[form].length, byObjective: by };
}
