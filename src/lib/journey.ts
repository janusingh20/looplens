// The learner's journey through LoopLens, from the pre test to the summary:
// everything that is not a single problem's trace. Pure functions plus
// guarded storage, so it can be unit tested without a browser.
//
// Progress is kept in this browser (localStorage), so a learner in a short
// session (constraint C1) can stop after any step and pick up later.

import { TESTS, type FormId } from '../content/tests';
import { PROBLEMS } from '../content/problems';

export interface TestAnswer {
  /** null when the learner skipped the item */
  answer: string | null;
  /** 1 to 4; null when skipped */
  confidence: number | null;
  ms: number;
}

export interface TestRun {
  /** index of the item on screen */
  cur: number;
  answers: Record<string, TestAnswer>;
  submitted: boolean;
}

export interface HeaderAttempt {
  text: string;
  correct: boolean;
  variant: string;
}

export interface HeaderState {
  attempts: HeaderAttempt[];
  /** the learner moved on (after a right answer, or after seeing a working check) */
  done: boolean;
}

export interface CheckpointEntry {
  count: string;
  final: string;
  output: string;
}

export interface Journey {
  v: 2;
  /** which form comes first: 'AB' means Form A before practice and Form B after */
  order: 'AB' | 'BA';
  pre: TestRun;
  post: TestRun;
  orientationDone: boolean;
  headers: Record<string, HeaderState>;
  checkpoint: { entries: Record<string, CheckpointEntry>; submitted: boolean };
  rule: { text: string; stage: 'write' | 'review' | 'done' };
  startedAt: string | null;
}

const KEY = 'looplens.journey.v2';

const emptyRun = (): TestRun => ({ cur: 0, answers: {}, submitted: false });

export function newJourney(random: () => number = Math.random): Journey {
  return {
    v: 2,
    order: random() < 0.5 ? 'AB' : 'BA',
    pre: emptyRun(),
    post: emptyRun(),
    orientationDone: false,
    headers: {},
    checkpoint: { entries: {}, submitted: false },
    rule: { text: '', stage: 'write' },
    startedAt: null,
  };
}

export const formFor = (j: Journey, which: 'pre' | 'post'): FormId => (which === 'pre' ? j.order[0] : j.order[1]) as FormId;

function validRun(r: unknown, form: FormId): r is TestRun {
  if (!r || typeof r !== 'object') return false;
  const x = r as TestRun;
  if (typeof x.cur !== 'number' || x.cur < 0 || x.cur > TESTS[form].length || typeof x.submitted !== 'boolean') return false;
  if (!x.answers || typeof x.answers !== 'object') return false;
  const ids = new Set(TESTS[form].map((it) => it.id));
  return Object.entries(x.answers).every(([id, a]) => ids.has(id) && a && (a.answer === null || typeof a.answer === 'string') && (a.confidence === null || (typeof a.confidence === 'number' && a.confidence >= 1 && a.confidence <= 4)));
}

/** Anything that doesn't match the current tests and problem bank is dropped, not trusted. */
export function parseJourney(raw: string | null): Journey | null {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw) as Journey;
    if (j.v !== 2 || (j.order !== 'AB' && j.order !== 'BA')) return null;
    if (!validRun(j.pre, formFor(j, 'pre')) || !validRun(j.post, formFor(j, 'post'))) return null;
    if (typeof j.orientationDone !== 'boolean' || !j.headers || !j.checkpoint || !j.rule) return null;
    const ids = new Set(PROBLEMS.map((p) => p.id));
    if (!Object.keys(j.headers).every((id) => ids.has(id))) return null;
    if (!Object.keys(j.checkpoint.entries ?? {}).every((id) => ids.has(id))) return null;
    if (!['write', 'review', 'done'].includes(j.rule.stage) || typeof j.rule.text !== 'string') return null;
    return j;
  } catch {
    return null;
  }
}

export function loadJourney(): Journey | null {
  try {
    return parseJourney(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function saveJourney(j: Journey) {
  try {
    localStorage.setItem(KEY, JSON.stringify(j));
  } catch {
    /* storage blocked or full: progress just won't survive a reload */
  }
}

export function clearJourney() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** A checkpoint problem counts as answered when all three fields are filled in. */
export const entryComplete = (e: CheckpointEntry | undefined) => Boolean(e && e.count.trim() && e.final.trim() && e.output.trim());
