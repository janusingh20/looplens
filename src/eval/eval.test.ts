import { describe, expect, it } from 'vitest';
import { TESTS } from '../content/tests';
import type { LogEvent } from '../lib/log';
import { analyze, OPPORTUNITIES, participantsCsv } from './analyze';
import { parseLogFile, participantsFrom } from './participants';
import { simulatedStudy } from './simulate';
import { bootstrapMeanDiff, formatP, formatR, mannWhitneyU, median, normalizedGain, rank, wilcoxonSignedRank } from './stats';

describe('statistics (reference values from SciPy 1.18)', () => {
  it('ranks ties with the mean rank', () => {
    expect(rank([3, 1, 3, 2]).ranks).toEqual([3.5, 1, 3.5, 2]);
    expect(rank([3, 1, 3, 2]).ties).toEqual([2]);
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it('Wilcoxon signed rank matches scipy.stats.wilcoxon (approx, continuity correction)', () => {
    const pre = [0, 2, 2, 6, 2, 7, 5, 1, 4, 3];
    const post = [8, 9, 8, 5, 8, 10, 5, 10, 8, 9];
    const w = wilcoxonSignedRank(pre, post);
    expect(Math.min(w.wPlus, w.wMinus)).toBe(1);
    expect(w.zeros).toBe(1);
    expect(w.p).toBeCloseTo(0.012537586567640932, 6);
    const w2 = wilcoxonSignedRank([1.1, 2.5, 3.2, 4.8], [2.0, 1.0, 5.5, 6.1]);
    expect(Math.min(w2.wPlus, w2.wMinus)).toBe(3);
    expect(w2.p).toBeCloseTo(0.5838824207703652, 6);
  });

  it('Mann Whitney U matches scipy.stats.mannwhitneyu (asymptotic, continuity correction)', () => {
    const t = mannWhitneyU([8, 7, 6, -1, 6, 3, 0, 9, 4, 6], [0, 2, -1, 0, 2, 2, 2, 2, 1, 0])!;
    expect(t.u).toBe(83);
    expect(t.p).toBeCloseTo(0.012783394413559976, 6);
    const f = mannWhitneyU([1, 8, 2, 2, 8, 0, 2, 7, 2, 5, 1, 4, 3, 6, 1], [6, 3, 0, 1, 6, 3, 6, 6, 2])!;
    expect(f.u).toBe(63);
    expect(f.p).toBeCloseTo(0.8091895572769678, 6);
    expect(mannWhitneyU([], [1])).toBeNull();
  });

  it('normalized gain, bootstrap interval, and formatting', () => {
    expect(normalizedGain(40, 70)).toBeCloseTo(0.5);
    const ci = bootstrapMeanDiff([5, 6, 7, 8], [1, 2, 3, 4])!;
    expect(ci[0]).toBeLessThan(4);
    expect(ci[1]).toBeGreaterThan(4);
    expect(bootstrapMeanDiff([5, 6, 7, 8], [1, 2, 3, 4])).toEqual(ci);
    expect(formatP(0.0125)).toBe('p = .013');
    expect(formatP(0.0004)).toBe('p < .001');
    expect(formatR(-0.104)).toBe('-.10');
  });
});

describe('participants from the event log', () => {
  const at = (s: number) => new Date(Date.UTC(2026, 10, 20, 15, 0, s)).toISOString();
  const ev = (seq: number, type: string, data: Record<string, unknown>, sid = 'abc'): LogEvent => ({ sid, seq, t: at(seq * 10), type, data });
  const test = (phase: 'pre' | 'post', form: 'A' | 'B', right: number, start: number) =>
    TESTS[form].map((it, k) => ev(start + k, 'test_answer', { phase, form, problem: it.id, correct: k < right, misconception: k < right ? null : 'M2', confidence: 4, skipped: false }));

  const log: LogEvent[] = [
    ev(0, 'session_start', { condition: 'watch', order: 'BA' }),
    ev(1, 'stage', { stage: 'problem-9', condition: 'watch' }),
    ev(2, 'restart_all', {}),
    ev(3, 'session_start', { condition: 'predict', order: 'AB' }),
    ev(4, 'stage', { stage: 'pretest', condition: 'predict' }),
    ...test('pre', 'A', 3, 5),
    ev(15, 'test_submit', { phase: 'pre', form: 'A', right: 3, total: 10 }),
    ev(16, 'stage', { stage: 'problem-4', condition: 'predict' }),
    ev(17, 'prediction', { problem: 'P04', track: 'main', correct: false, misconception: 'M1' }),
    ev(18, 'prediction', { problem: 'P04', track: 'main', correct: true, misconception: null }),
    ev(19, 'prediction', { problem: 'P05', track: 'try', correct: false, misconception: 'M3' }),
    ev(20, 'header_attempt', { problem: 'P10', track: 'main', correct: false, misconception: 'M2' }),
    ev(21, 'checkpoint_answer', { problem: 'P12', slot: 'final', correct: false, misconception: 'M4' }),
    ev(22, 'checkpoint_submit', { right: 8, total: 9 }),
    ev(23, 'stage', { stage: 'posttest', condition: 'predict' }),
    ...test('post', 'B', 7, 24),
    ev(34, 'test_submit', { phase: 'post', form: 'B', right: 7, total: 10 }),
    ev(35, 'counting_rule', { text: 'List the values, then count them.' }),
    ev(36, 'journey_done', { minutes: 31 }),
    ev(0, 'stage', { stage: 'bank', condition: 'predict' }, 'bankonly'),
  ];

  it('keeps the last journey of an id and reads every field', () => {
    const ps = participantsFrom(log);
    expect(ps).toHaveLength(1); // the bank only visitor is left out
    const p = ps[0];
    expect(p.condition).toBe('predict');
    expect(p.order).toBe('AB');
    expect(p.pre?.right).toBe(3);
    expect(p.post?.right).toBe(7);
    expect(p.post?.form).toBe('B');
    expect(p.attempted).toEqual(['P04', 'P10', 'P12']); // the problem bank "Try it" attempt is not the journey
    expect(p.errors).toEqual({ P04: ['M1'], P10: ['M2'], P12: ['M4'] });
    expect(p.predictions).toBe(2);
    expect(p.checkpoint).toEqual({ right: 8, total: 9 });
    expect(p.furthest).toBe('posttest');
    expect(p.time.pretest).toBe(120_000);
    expect(p.completed).toBe(true);
    expect(p.rule).toMatch(/count them/);
    expect(p.minutes).toBe(31);
  });

  it('reads an exported JSON file and refuses anything else', () => {
    expect(parseLogFile(JSON.stringify(log))).toHaveLength(log.length);
    expect(() => parseLogFile('{"hello": 1}')).toThrow(/not a LoopLens event log/);
  });
});

describe('the simulated study through the analysis', () => {
  const events = simulatedStudy();
  const ps = participantsFrom(events);
  const r = analyze(ps);

  it('is the same every time (seeded) and assigns equal groups', () => {
    expect(simulatedStudy()).toEqual(events);
    expect(ps).toHaveLength(24);
    expect(r.predict).toBe(12);
    expect(r.watch).toBe(12);
    expect(ps.every((p) => p.simulated)).toBe(true);
  });

  it('runs every analysis step', () => {
    expect(r.rq1.n).toBeGreaterThan(5);
    expect(r.rq1.test?.p).toBeGreaterThan(0);
    expect(r.rq2.test?.p).toBeLessThanOrEqual(1);
    expect(r.rq2.ci).not.toBeNull();
    for (const m of ['M1', 'M2', 'M3', 'M4', 'M5'] as const) expect(r.rq3.curves[m].length).toBe(OPPORTUNITIES[m].length);
    expect(r.rq4.perStage.length).toBeGreaterThan(10);
    expect(r.rq4.completed).toBeLessThanOrEqual(r.rq4.started);
    expect(r.forms.pairs).toHaveLength(10);
    const csv = participantsCsv(ps).trim().split('\n');
    expect(csv).toHaveLength(25);
    expect(csv[0]).toMatch(/^participant,simulated,condition,order,pre_form,pre,post_form,post,gain/);
  });
});
