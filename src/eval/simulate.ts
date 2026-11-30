// A simulated study: made up participants, generated here, so every step of
// the analysis can be checked end to end before any real data exists. These
// are NOT results. The model below assumes that feedback repairs a held
// misconception more often than watching does, so any Predict advantage in
// this data comes from that assumption and says nothing about LoopLens.
//
// Each simulated participant goes through the same events the app logs:
// session_start, stage, test_answer, prediction, header_attempt,
// checkpoint_answer, counting_rule, journey_done.

import { PROBLEMS, problemNumber } from '../content/problems';
import { TESTS, type FormId } from '../content/tests';
import type { LogEvent } from '../lib/log';
import { buildSlots } from '../sim/diagnose';
import { simulate } from '../sim/simulate';
import type { MisconceptionId } from '../sim/types';
import { rng } from './stats';

export const SIM_PARTICIPANTS = 24;
export const SIM_SEED = 6460;

/** Chance a simulated participant starts out holding each misconception. */
const HOLD: Record<MisconceptionId, number> = { M1: 0.45, M2: 0.7, M3: 0.35, M4: 0.6, M5: 0.5 };
/** Chance a held misconception shows when a problem or item gives it a chance. */
const SHOW = 0.85;
/** Chance one round of feedback repairs a misconception (Predict), or that watching a problem does (Watch). */
const REPAIR_PREDICT = 0.4;
const REPAIR_WATCH = 0.1;
/** Chance of a right answer where no held misconception applies. */
const KNOW = 0.85;
/** Chance a participant stops partway through. */
const DROPOUT = 0.12;

/** Which checkpoint question can show each misconception. */
const CP_FITS: Record<MisconceptionId, string[]> = { M1: ['count'], M2: ['count', 'output'], M3: ['output'], M4: ['final'], M5: ['count', 'output'] };

export function simulatedStudy(n = SIM_PARTICIPANTS, seed = SIM_SEED): LogEvent[] {
  const rand = rng(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const dur = (medianSeconds: number) => Math.round(medianSeconds * 1000 * Math.exp(0.35 * gauss()));
  const events: LogEvent[] = [];

  // random assignment, in equal groups
  const conditions: ('predict' | 'watch')[] = Array.from({ length: n }, (_, k) => (k % 2 ? 'watch' : 'predict'));
  for (let k = conditions.length - 1; k > 0; k--) {
    const j = Math.floor(rand() * (k + 1));
    [conditions[k], conditions[j]] = [conditions[j], conditions[k]];
  }

  for (let k = 0; k < n; k++) {
    const sid = `sim${String(k + 1).padStart(2, '0')}`;
    const condition = conditions[k];
    const order = rand() < 0.5 ? 'AB' : 'BA';
    const expert = k === 3; // one participant who already knows it all (a ceiling score)
    const know = expert ? 0.97 : KNOW;
    const holds = new Set<MisconceptionId>(expert ? [] : (Object.keys(HOLD) as MisconceptionId[]).filter((m) => rand() < HOLD[m]));
    const stopAt = rand() < DROPOUT ? 4 + Math.floor(rand() * 10) : null;
    const start = Date.UTC(2026, 10, 20, 14, 0) + k * 3_600_000 + Math.floor(rand() * 1_800_000);
    let clock = start;
    let seq = 0;
    const emit = (type: string, data: Record<string, unknown>, ms = 0) => {
      clock += ms;
      events.push({ sid, seq: seq++, t: new Date(clock).toISOString(), type, data });
    };
    const stage = (id: string, gap = 1500) => emit('stage', { stage: id, condition }, gap);

    const takeTest = (phase: 'pre' | 'post', form: FormId) => {
      stage(phase === 'pre' ? 'pretest' : 'posttest');
      let right = 0;
      for (const it of TESTS[form]) {
        const ms = dur(35);
        const sig = it.signatures.find((s) => s.misconception && holds.has(s.misconception));
        let correct = false;
        let misconception: MisconceptionId | null = null;
        let answer = '?';
        let confidence: number;
        if (sig && rand() < SHOW) {
          misconception = sig.misconception;
          answer = sig.answer;
          confidence = rand() < 0.7 ? 3 + Math.round(rand()) : 2;
        } else if (rand() < know) {
          correct = true;
          answer = it.answer;
          confidence = 2 + Math.floor(rand() * 3);
        } else confidence = 1 + Math.round(rand());
        if (correct) right++;
        emit('test_answer', { phase, form, problem: it.id, slot: it.kind, answer, expected: it.answer, correct, misconception, confidence, skipped: false, ms }, ms);
      }
      emit('test_submit', { phase, form, right, total: TESTS[form].length }, 800);
      return right;
    };

    emit('session_start', { condition, screen: 'start', order, study: true, sim: true });
    stage('start', 0);
    const pre = takeTest('pre', order[0] as FormId);
    stage('orientation');
    clock += dur(100);

    const checkpoint: Record<string, unknown>[] = [];
    let cpRight = 0;
    let dropped = false;
    for (const p of PROBLEMS) {
      const num = problemNumber(p.id);
      stage(`problem-${num}`);
      if (stopAt !== null && num === stopAt) {
        clock += dur(60);
        dropped = true;
        break;
      }
      if (p.role === 'checkpoint') {
        for (const q of ['count', 'final', 'output']) {
          const m = p.targets.find((t) => holds.has(t) && CP_FITS[t].includes(q));
          const showed = Boolean(m) && rand() < SHOW;
          const correct = !showed && rand() < know;
          if (correct) cpRight++;
          checkpoint.push({ problem: p.id, slot: q, correct, misconception: showed ? m : null });
        }
        clock += dur(140);
        continue;
      }
      if (condition === 'watch' || p.role === 'worked') {
        clock += dur(p.role === 'worked' ? 80 : 60);
        if (condition === 'watch') for (const m of p.targets) if (holds.has(m) && rand() < REPAIR_WATCH) holds.delete(m);
        continue;
      }
      if (p.role === 'header') {
        const m = p.targets.find((t) => holds.has(t));
        if (m && rand() < SHOW) {
          emit('header_attempt', { problem: p.id, track: 'main', correct: false, misconception: m }, dur(40));
          if (rand() < REPAIR_PREDICT) holds.delete(m);
        }
        emit('header_attempt', { problem: p.id, track: 'main', correct: true, misconception: null }, dur(40));
        continue;
      }
      // faded and independent problems: one prediction per slot the app would ask
      const mode = p.role === 'faded' ? 'faded' : 'independent';
      const slots = buildSlots(p, simulate(p), mode).length;
      let asked = 0;
      for (const m of p.targets) {
        if (!holds.has(m) || rand() >= SHOW) continue;
        const times = rand() < 0.3 ? 2 : 1;
        for (let i = 0; i < times && asked < slots; i++, asked++) emit('prediction', { problem: p.id, mode, track: 'main', correct: false, misconception: m, ms: dur(9) }, dur(9));
        if (rand() < REPAIR_PREDICT) holds.delete(m);
      }
      for (; asked < slots; asked++) {
        const slip = rand() > know + (1 - know) * 0.7;
        emit('prediction', { problem: p.id, mode, track: 'main', correct: !slip, misconception: null, ms: dur(6) }, dur(6));
      }
    }
    if (dropped) continue;

    for (const c of checkpoint) emit('checkpoint_answer', c);
    emit('checkpoint_submit', { right: cpRight, total: checkpoint.length });
    stage('checkpoint');
    clock += dur(45);
    const post = takeTest('post', order[1] as FormId);
    stage('rule');
    emit('counting_rule', { text: '', chars: 0, skipped: true }, dur(50));
    stage('done');
    emit('journey_done', { condition, order, pre, post, minutes: Math.round((clock - start) / 60000) });
  }
  return events;
}
