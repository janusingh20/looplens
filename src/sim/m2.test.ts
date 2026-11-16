import { describe, expect, it } from 'vitest';
import { HEADLINES, MESSAGES } from '../content/feedback';
import { PROBLEMS, byId } from '../content/problems';
import { ALL_ITEMS, TESTS, scoreForm, scoreItem } from '../content/tests';
import { newJourney, parseJourney } from '../lib/journey';
import { frontier, STAGES, stageIndex } from '../lib/stages';
import { buildSlots, diagnoseFinal, phaseAsked } from './diagnose';
import { judgeHeader, otherChecks, parseCheck, runCheck } from './header';
import { simulate } from './simulate';
import type { Problem } from './types';

const P = (id: string) => byId(id) as Problem;

describe('header problems: the learner writes the check', () => {
  const t10 = { v: 'i', start: 3, update: { kind: 'add', by: 3 } as const, values: [3, 6, 9, 12] };
  const judge = (txt: string) => {
    const c = parseCheck(txt, 'i');
    if ('error' in c) throw new Error(c.error);
    return judgeHeader(t10, c);
  };

  it('reads checks written either way round, with or without spaces and a semicolon', () => {
    expect(parseCheck('i<=12', 'i')).toMatchObject({ op: '<=', bound: 12, text: 'i <= 12' });
    expect(parseCheck(' 15 > i ; ', 'i')).toMatchObject({ op: '<', bound: 15, text: 'i < 15' });
    expect(parseCheck('(i != 15)', 'i')).toMatchObject({ op: '!=', bound: 15 });
  });

  it('explains what it cannot read without judging it', () => {
    expect(parseCheck('', 'i')).toHaveProperty('error');
    expect(parseCheck('i = 12', 'i')).toHaveProperty('error');
    expect(parseCheck('x < 12', 'i')).toHaveProperty('error');
    expect(parseCheck('i > 0 && i < 13', 'i')).toHaveProperty('error');
    expect(parseCheck('i < twelve', 'i')).toHaveProperty('error');
  });

  it('accepts every check that gives exactly the target values', () => {
    for (const ok of ['i <= 12', 'i < 15', 'i < 13', 'i != 15', '14 >= i']) expect(judge(ok).correct, ok).toBe(true);
    expect(otherChecks(t10, 'i <= 12')).toEqual(['i < 15', 'i != 15']);
  });

  it('names the M2 slip when < stops one pass early at the bound', () => {
    const v = judge('i < 12');
    expect(v).toMatchObject({ correct: false, variant: 'header.oneShort', misconception: 'M2' });
    expect(v.run.values).toEqual([3, 6, 9]);
    expect(v.message).toContain('`12 < 12` is false');
  });

  it('names one pass extra, a loop that never starts, and one that never stops', () => {
    expect(judge('i <= 15')).toMatchObject({ variant: 'header.oneExtra', misconception: 'M2' });
    expect(judge('i > 12')).toMatchObject({ variant: 'header.zero' });
    expect(judge('i != 13')).toMatchObject({ variant: 'header.infinite' });
    expect(judge('i < 9')).toMatchObject({ variant: 'header.other' });
  });

  it('agrees with the bank: the reference check of P10 and P11 solves them', () => {
    for (const id of ['P10', 'P11']) {
      const p = P(id);
      const r = runCheck(p.start, p.update, p.op, p.bound);
      expect(r.values, id).toEqual(p.header?.values);
      expect(simulate(p).bodyValues, id).toEqual(p.header?.values);
    }
  });
});

describe('pre and post test (A3)', () => {
  it('has two parallel forms of ten items with the same kinds in the same order', () => {
    expect(TESTS.A).toHaveLength(10);
    expect(TESTS.B).toHaveLength(10);
    expect(TESTS.A.map((x) => x.kind)).toEqual(TESTS.B.map((x) => x.kind));
    expect(TESTS.A.map((x) => x.objectives)).toEqual(TESTS.B.map((x) => x.objectives));
  });

  it('scores every key as right and every listed signature as wrong', () => {
    for (const it of ALL_ITEMS) {
      expect(scoreItem(it, it.answer).correct, it.id).toBe(true);
      for (const a of it.header?.accept ?? []) expect(scoreItem(it, a).correct, `${it.id} ${a}`).toBe(true);
      for (const s of it.signatures) {
        const r = scoreItem(it, s.answer);
        expect(r.correct, `${it.id} ${s.answer}`).toBe(false);
        expect(r.misconception, `${it.id} ${s.answer}`).toBe(s.misconception);
      }
    }
  });

  it('is forgiving about spacing but not about values', () => {
    const a3 = TESTS.A[2];
    expect(scoreItem(a3, ' 1  2 3 ').correct).toBe(true);
    expect(scoreItem(a3, '1,2,3').correct).toBe(false);
    expect(scoreItem(a3, null).correct).toBe(false);
  });

  it('adds up a form and its objectives (LO1 is read from signatures, not scored)', () => {
    const all = Object.fromEntries(TESTS.A.map((it) => [it.id, { answer: it.answer }]));
    const s = scoreForm('A', all);
    expect(s).toMatchObject({ right: 10, total: 10 });
    expect(s.byObjective.LO2).toEqual({ right: 3, total: 3 });
    expect(s.byObjective.LO3).toEqual({ right: 4, total: 4 });
    expect(s.byObjective.LO5).toEqual({ right: 2, total: 2 });
    expect(scoreForm('B', {}).right).toBe(0);
  });
});

describe('phase questions fade from problem 6 (Milestone 1 feedback)', () => {
  it('asks every phase up to P05 and only the first and last passes from P06', () => {
    const phaseSlots = (id: string) => buildSlots(P(id), simulate(P(id)), 'independent').filter((s) => s.kind === 'phase').length;
    expect(phaseSlots('P04')).toBe(simulate(P('P04')).rows.length - 1);
    expect(phaseSlots('P05')).toBe(simulate(P('P05')).rows.length - 1);
    expect(phaseSlots('P06')).toBe(8);
    expect(phaseSlots('P07')).toBe(8);
    // loops with zero or one pass are all boundary
    expect(phaseSlots('P08')).toBe(simulate(P('P08')).rows.length - 1);
    expect(phaseSlots('P09')).toBe(simulate(P('P09')).rows.length - 1);
  });

  it('always keeps the moments where M3 and M4 show up', () => {
    const p = P('P06');
    const t = simulate(p);
    const asked = t.rows.map((_, r) => phaseAsked(p, t, r));
    expect(asked[1]).toBe(true); // the first check after initialize (M3)
    expect(asked[2]).toBe(true); // the first body
    expect(asked[t.rows.findIndex((r) => r.finalUpdate)]).toBe(true); // M4
    expect(asked[t.rows.findIndex((r) => r.finalCheck)]).toBe(true);
    expect(asked[t.rows.length - 1]).toBe(true); // exit
    expect(asked.filter((x) => !x).length).toBeGreaterThan(1);
  });
});

describe('short feedback for misconceptions met before', () => {
  it('has a one line version for every misconception message', () => {
    for (const v of Object.keys(MESSAGES)) {
      if (/^M\d/.test(v)) expect(HEADLINES[v], v).toBeDefined();
    }
  });

  it('keeps the one line version shorter than the whole message', () => {
    const p = P('P02');
    const t = simulate(p);
    const v = diagnoseFinal(P('P12'), simulate(P('P12')), 19);
    expect(v.misconception).toBe('M4');
    expect(v.headline.length).toBeLessThan(v.message.length);
    expect(t.finalI).toBe(11);
  });
});

describe('checkpoint: where the loop ends', () => {
  it('diagnoses the last value the body used, the bound, and a zero pass loop', () => {
    expect(diagnoseFinal(P('P12'), simulate(P('P12')), 23).correct).toBe(true);
    expect(diagnoseFinal(P('P12'), simulate(P('P12')), 19)).toMatchObject({ misconception: 'M4', variant: 'M4.final.lastBody' });
    expect(diagnoseFinal(P('P12'), simulate(P('P12')), 20)).toMatchObject({ misconception: 'M4', variant: 'M4.final.bound' });
    expect(diagnoseFinal(P('P13'), simulate(P('P13')), 5)).toMatchObject({ misconception: 'M4' });
    expect(diagnoseFinal(P('P14'), simulate(P('P14')), 5)).toMatchObject({ misconception: 'M5', variant: 'M5.final' });
    expect(diagnoseFinal(P('P14'), simulate(P('P14')), 7)).toMatchObject({ misconception: null, variant: 'generic.final' });
  });
});

describe('the journey', () => {
  it('runs pre test, warm up, 14 problems, checkpoint results, post test, rule, summary', () => {
    expect(STAGES.map((s) => s.id)).toEqual(['pretest', 'orientation', ...PROBLEMS.map((_, k) => `problem-${k + 1}`), 'checkpoint', 'posttest', 'rule', 'done']);
    expect(stageIndex({ name: 'problem', index: 6 })).toBe(7);
    expect(stageIndex({ name: 'bank' })).toBe(-1);
  });

  it('opens stages up to the first one not done', () => {
    const done = STAGES.map((_, k) => k < 5);
    expect(frontier(done)).toBe(5);
    expect(frontier(STAGES.map(() => true))).toBe(STAGES.length - 1);
  });

  it('assigns the form order at random and keeps it', () => {
    expect(newJourney(() => 0.1).order).toBe('AB');
    expect(newJourney(() => 0.9).order).toBe('BA');
    const j = newJourney(() => 0.9);
    expect(parseJourney(JSON.stringify(j))).toEqual(j);
  });

  it('drops saved progress that does not match the current tests', () => {
    const j = newJourney(() => 0.1);
    expect(parseJourney('not json')).toBeNull();
    expect(parseJourney(JSON.stringify({ ...j, v: 1 }))).toBeNull();
    expect(parseJourney(JSON.stringify({ ...j, pre: { ...j.pre, answers: { Z9: { answer: '1', confidence: 2, ms: 1 } } } }))).toBeNull();
    expect(parseJourney(JSON.stringify({ ...j, pre: { ...j.pre, answers: { A1: { answer: '6', confidence: 9, ms: 1 } } } }))).toBeNull();
    expect(parseJourney(JSON.stringify({ ...j, pre: { ...j.pre, answers: { A1: { answer: '6', confidence: 3, ms: 1 } } } }))).not.toBeNull();
  });
});
