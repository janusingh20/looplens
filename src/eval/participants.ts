// From the anonymous event log to one record per participant.
//
// A participant is one anonymous id (sid). The id stays the same for a
// browser until "Start over", which begins a new id, so a file exported from
// one browser, a Google Sheet with everyone's events, and the simulated study
// all go through this same code.

import { PROBLEMS } from '../content/problems';
import { TESTS, type FormId } from '../content/tests';
import type { LogEvent } from '../lib/log';
import { STAGES } from '../lib/stages';
import type { MisconceptionId, Objective } from '../sim/types';

export type Condition = 'predict' | 'watch';

export interface ItemResult {
  correct: boolean;
  misconception: MisconceptionId | null;
  confidence: number | null;
  skipped: boolean;
}

export interface TestResult {
  form: FormId;
  right: number;
  total: number;
  /** right and total for each objective the form scores (LO2 to LO5) */
  byObjective: Partial<Record<Objective, { right: number; total: number }>>;
  items: Record<string, ItemResult>;
}

export interface Participant {
  id: string;
  simulated: boolean;
  condition: Condition;
  /** test form order, AB or BA */
  order: string | null;
  /** only tests the participant finished */
  pre: TestResult | null;
  post: TestResult | null;
  /** problems worked on, by id */
  attempted: string[];
  /** misconceptions shown in each problem: wrong predictions, header checks, checkpoint answers */
  errors: Record<string, MisconceptionId[]>;
  predictions: number;
  checkpoint: { right: number; total: number } | null;
  /** milliseconds on each screen, by stage id (pretest, problem-6, ...) */
  time: Record<string, number>;
  /** the furthest stage of the journey reached, by stage id */
  furthest: string | null;
  completed: boolean;
  rule: string | null;
  minutes: number | null;
}

/** Time on one screen counts at most 20 minutes, so a tab left open overnight doesn't swamp the medians. */
export const IDLE_CAP_MS = 20 * 60 * 1000;

const STAGE_ORDER = new Map(STAGES.map((s, k) => [s.id, k]));
const PROBLEM_IDS = new Set(PROBLEMS.map((p) => p.id));

const str = (x: unknown): string | null => (typeof x === 'string' ? x : null);
const isM = (x: unknown): x is MisconceptionId => typeof x === 'string' && /^M[1-5]$/.test(x);

function testResult(events: LogEvent[], phase: 'pre' | 'post'): TestResult | null {
  const answers = events.filter((e) => e.type === 'test_answer' && e.data.phase === phase);
  const submitted = events.some((e) => e.type === 'test_submit' && e.data.phase === phase);
  if (!submitted || !answers.length) return null;
  const form = (str(answers[answers.length - 1].data.form) ?? 'A') as FormId;
  const items: Record<string, ItemResult> = {};
  for (const e of answers) {
    const id = str(e.data.problem);
    if (!id) continue;
    // a later answer to the same item (after Back) replaces the earlier one
    items[id] = {
      correct: e.data.correct === true,
      misconception: isM(e.data.misconception) ? e.data.misconception : null,
      confidence: typeof e.data.confidence === 'number' ? e.data.confidence : null,
      skipped: e.data.skipped === true,
    };
  }
  const byObjective: TestResult['byObjective'] = {};
  let right = 0;
  for (const it of TESTS[form] ?? []) {
    const ok = Boolean(items[it.id]?.correct);
    if (ok) right++;
    for (const o of it.objectives) {
      if (o === 'LO1') continue;
      const cur = (byObjective[o] ??= { right: 0, total: 0 });
      cur.total++;
      if (ok) cur.right++;
    }
  }
  return { form, right, total: (TESTS[form] ?? []).length, byObjective, items };
}

/** One participant from the events of one id (sorted by sequence number). */
export function toParticipant(id: string, all: LogEvent[]): Participant {
  // an older log may hold a restart inside one id: keep the last journey
  const lastRestart = all.map((e) => e.type).lastIndexOf('restart_all');
  const events = lastRestart >= 0 ? all.slice(lastRestart + 1) : all;
  const starts = events.filter((e) => e.type === 'session_start');
  const first = starts[0]?.data ?? {};
  const stageEvents = events.filter((e) => e.type === 'stage');
  const fromStages = stageEvents.filter((e) => e.data.condition === 'watch').length > stageEvents.length / 2 ? 'watch' : 'predict';
  const condition: Condition = first.condition === 'watch' || first.condition === 'predict' ? (first.condition as Condition) : fromStages;

  const attempted: string[] = [];
  const errors: Record<string, MisconceptionId[]> = {};
  let predictions = 0;
  for (const e of events) {
    const inJourney = (e.type === 'prediction' || e.type === 'header_attempt') && e.data.track === 'main';
    if (!inJourney && e.type !== 'checkpoint_answer') continue;
    const pid = str(e.data.problem);
    if (!pid || !PROBLEM_IDS.has(pid)) continue;
    if (e.type === 'prediction') predictions++;
    if (!attempted.includes(pid)) attempted.push(pid);
    if (e.data.correct === false && isM(e.data.misconception)) {
      const list = (errors[pid] ??= []);
      if (!list.includes(e.data.misconception)) list.push(e.data.misconception);
    }
  }

  const time: Record<string, number> = {};
  let furthest: string | null = null;
  const ordered = [...stageEvents].sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
  ordered.forEach((e, k) => {
    const stage = str(e.data.stage);
    if (!stage) return;
    const at = STAGE_ORDER.get(stage);
    if (at !== undefined && (furthest === null || at > (STAGE_ORDER.get(furthest) ?? -1))) furthest = stage;
    const next = ordered[k + 1];
    if (!next) return;
    const ms = Math.min(IDLE_CAP_MS, Math.max(0, Date.parse(next.t) - Date.parse(e.t)));
    time[stage] = (time[stage] ?? 0) + ms;
  });

  const cp = [...events].reverse().find((e) => e.type === 'checkpoint_submit');
  const rule = [...events].reverse().find((e) => e.type === 'counting_rule' && typeof e.data.text === 'string' && e.data.text.trim());
  const done = [...events].reverse().find((e) => e.type === 'journey_done');
  return {
    id,
    simulated: first.sim === true,
    condition,
    order: str(first.order),
    pre: testResult(events, 'pre'),
    post: testResult(events, 'post'),
    attempted,
    errors,
    predictions,
    checkpoint: cp ? { right: Number(cp.data.right) || 0, total: Number(cp.data.total) || 0 } : null,
    time,
    furthest,
    completed: Boolean(done),
    rule: rule ? String(rule.data.text) : null,
    minutes: done && typeof done.data.minutes === 'number' ? done.data.minutes : null,
  };
}

/** Group a log into participants. Ids that never reached the journey (only the problem bank, say) are left out. */
export function participantsFrom(events: LogEvent[]): Participant[] {
  const byId = new Map<string, LogEvent[]>();
  for (const e of events) {
    if (!e || typeof e.sid !== 'string' || typeof e.type !== 'string' || !e.data) continue;
    const list = byId.get(e.sid) ?? [];
    list.push(e);
    byId.set(e.sid, list);
  }
  const out: Participant[] = [];
  for (const [id, list] of byId) {
    list.sort((a, b) => a.seq - b.seq);
    const p = toParticipant(id, list);
    const reached = p.pre || p.post || p.attempted.length || (p.furthest !== null && p.furthest !== 'start');
    if (reached) out.push(p);
  }
  return out;
}

/** Read events from an exported file: the JSON from the problem bank page (an array of events). */
export function parseLogFile(text: string): LogEvent[] {
  const data: unknown = JSON.parse(text);
  const list = Array.isArray(data) ? data : data && typeof data === 'object' && Array.isArray((data as { events?: unknown }).events) ? (data as { events: unknown[] }).events : null;
  if (!list) throw new Error('This file is not a LoopLens event log (expected a JSON list of events).');
  return list.filter((e): e is LogEvent => Boolean(e) && typeof e === 'object' && typeof (e as LogEvent).sid === 'string' && typeof (e as LogEvent).type === 'string');
}
