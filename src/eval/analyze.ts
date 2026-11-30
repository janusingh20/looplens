// The analysis steps of the evaluation plan (proposal, Table 3), run on
// participant records. The Evaluation page shows the result; the CSV goes to
// R or Python for the ANCOVA.

import { PROBLEMS, problemNumber } from '../content/problems';
import { TESTS, type FormId } from '../content/tests';
import { STAGES } from '../lib/stages';
import type { MisconceptionId, Objective } from '../sim/types';
import type { Participant } from './participants';
import { bootstrapMeanDiff, mannWhitneyU, mean, median, normalizedGain, wilcoxonSignedRank, type RankSum, type SignedRank } from './stats';

export const MISCONCEPTIONS: MisconceptionId[] = ['M1', 'M2', 'M3', 'M4', 'M5'];
export const SCORED_OBJECTIVES: Objective[] = ['LO2', 'LO3', 'LO4', 'LO5'];

/** A pre test at or above this share counts as a ceiling score and is analyzed separately (proposal, Participants). */
export const CEILING = 0.9;

/**
 * Practice opportunities for each misconception: the problems authored to
 * target it (each problem's `targets`), in the order of the journey. The worked
 * example asks for no predictions, so it is not an opportunity.
 */
export const OPPORTUNITIES: Record<MisconceptionId, string[]> = Object.fromEntries(
  MISCONCEPTIONS.map((m) => [m, PROBLEMS.filter((p) => p.role !== 'worked' && p.targets.includes(m)).map((p) => p.id)]),
) as Record<MisconceptionId, string[]>;

export interface CurvePoint {
  opportunity: number;
  /** the problem most participants met as this opportunity */
  problem: string;
  n: number;
  errors: number;
  rate: number;
}

export interface ConfidenceRow {
  label: string;
  confident: number;
  unsure: number;
}

export interface Report {
  n: number;
  predict: number;
  watch: number;
  rq1: {
    /** Predict participants with both tests, below the ceiling */
    n: number;
    ceiling: number;
    pre: number[];
    post: number[];
    meanPre: number;
    meanPost: number;
    medianPre: number;
    medianPost: number;
    g: number;
    test: SignedRank | null;
    byObjective: { objective: Objective; pre: number; post: number }[];
  };
  rq2: {
    predict: number[];
    watch: number[];
    medianPredict: number;
    medianWatch: number;
    meanDiff: number;
    ci: [number, number] | null;
    test: RankSum | null;
  };
  rq3: {
    curves: Record<MisconceptionId, CurvePoint[]>;
    confidence: { pre: ConfidenceRow[]; post: ConfidenceRow[] };
    rules: string[];
    /** checkpoint (A2): share right without the trace table, Predict and Watch */
    checkpoint: { predict: number; watch: number; nPredict: number; nWatch: number };
  };
  rq4: {
    perStage: { stage: string; label: string; n: number; median: number }[];
    started: number;
    completed: number;
    dropoff: { stage: string; label: string; count: number }[];
  };
  forms: {
    A: number[];
    B: number[];
    test: RankSum | null;
    pairs: { n: number; a: number | null; b: number | null; na: number; nb: number }[];
  };
}

const pct = (t: { right: number; total: number }) => (t.total ? (100 * t.right) / t.total : NaN);
const both = (p: Participant) => Boolean(p.pre && p.post);
const atCeiling = (p: Participant) => Boolean(p.pre && p.pre.right / p.pre.total >= CEILING);
const gain = (p: Participant) => (p.post?.right ?? 0) - (p.pre?.right ?? 0);

function curves(ps: Participant[]): Record<MisconceptionId, CurvePoint[]> {
  const out = {} as Record<MisconceptionId, CurvePoint[]>;
  for (const m of MISCONCEPTIONS) {
    const points: { n: number; errors: number; problems: Map<string, number> }[] = [];
    for (const p of ps) {
      // this participant's opportunities: the targeting problems they worked on, in journey order
      const mine = OPPORTUNITIES[m].filter((id) => p.attempted.includes(id));
      mine.forEach((id, k) => {
        const pt = (points[k] ??= { n: 0, errors: 0, problems: new Map() });
        pt.n++;
        if (p.errors[id]?.includes(m)) pt.errors++;
        pt.problems.set(id, (pt.problems.get(id) ?? 0) + 1);
      });
    }
    out[m] = points.map((pt, k) => ({
      opportunity: k + 1,
      problem: [...pt.problems.entries()].sort((a, b) => b[1] - a[1])[0][0],
      n: pt.n,
      errors: pt.errors,
      rate: pt.n ? pt.errors / pt.n : NaN,
    }));
  }
  return out;
}

function confidenceRows(ps: Participant[], phase: 'pre' | 'post'): ConfidenceRow[] {
  const rows = new Map<string, ConfidenceRow>([...MISCONCEPTIONS, 'other'].map((k) => [k, { label: k === 'other' ? 'Wrong, no signature' : k, confident: 0, unsure: 0 }]));
  for (const p of ps) {
    const t = p[phase];
    if (!t) continue;
    for (const r of Object.values(t.items)) {
      if (r.correct || r.skipped) continue;
      const row = rows.get(r.misconception ?? 'other') as ConfidenceRow;
      if ((r.confidence ?? 0) >= 3) row.confident++;
      else row.unsure++;
    }
  }
  return [...rows.values()];
}

export function analyze(ps: Participant[]): Report {
  const predict = ps.filter((p) => p.condition === 'predict');
  const watch = ps.filter((p) => p.condition === 'watch');

  // RQ1: do Predict learners improve? Paired pre and post, ceiling scores set aside.
  const paired = predict.filter(both);
  const rq1ps = paired.filter((p) => !atCeiling(p));
  const pre = rq1ps.map((p) => p.pre!.right);
  const post = rq1ps.map((p) => p.post!.right);
  const prePct = mean(rq1ps.map((p) => pct(p.pre!)));
  const postPct = mean(rq1ps.map((p) => pct(p.post!)));
  const byObjective = SCORED_OBJECTIVES.map((o) => {
    const mPre = rq1ps.map((p) => p.pre!.byObjective[o]).filter((x): x is { right: number; total: number } => Boolean(x && x.total));
    const mPost = rq1ps.map((p) => p.post!.byObjective[o]).filter((x): x is { right: number; total: number } => Boolean(x && x.total));
    return { objective: o, pre: mean(mPre.map(pct)), post: mean(mPost.map(pct)) };
  });

  // RQ2: more than Watch learners? Gains, both groups, ceiling scores set aside.
  const gP = predict.filter((p) => both(p) && !atCeiling(p)).map(gain);
  const gW = watch.filter((p) => both(p) && !atCeiling(p)).map(gain);

  // RQ4: time per screen, completion, and where people stop
  const perStage = STAGES.filter((s) => s.id !== 'done')
    .map((s) => {
      const times = ps.map((p) => p.time[s.id]).filter((x): x is number => typeof x === 'number' && x > 0);
      return { stage: s.id, label: s.label, n: times.length, median: median(times) };
    })
    .filter((x) => x.n > 0);
  const stopped = new Map<string, number>();
  for (const p of ps) if (!p.completed && p.furthest) stopped.set(p.furthest, (stopped.get(p.furthest) ?? 0) + 1);
  const dropoff = STAGES.filter((s) => stopped.has(s.id)).map((s) => ({ stage: s.id, label: s.label, count: stopped.get(s.id) as number }));

  // Form check (a Milestone 2 question): pre test only, so practice can't hide a harder form
  const preBy = (f: FormId) => ps.filter((p) => p.pre?.form === f);
  const scoresBy = (f: FormId) => preBy(f).map((p) => p.pre!.right);
  const pairs = TESTS.A.map((a, k) => {
    const b = TESTS.B[k];
    const rate = (f: FormId, id: string) => {
      const takers = preBy(f);
      return takers.length ? takers.filter((p) => p.pre!.items[id]?.correct).length / takers.length : null;
    };
    return { n: k + 1, a: rate('A', a.id), b: rate('B', b.id), na: preBy('A').length, nb: preBy('B').length };
  });

  const cpShare = (g: Participant[]) => {
    const withCp = g.filter((p) => p.checkpoint && p.checkpoint.total);
    return { share: withCp.length ? mean(withCp.map((p) => p.checkpoint!.right / p.checkpoint!.total)) : NaN, n: withCp.length };
  };
  const cpP = cpShare(predict);
  const cpW = cpShare(watch);

  return {
    n: ps.length,
    predict: predict.length,
    watch: watch.length,
    rq1: {
      n: rq1ps.length,
      ceiling: paired.length - rq1ps.length,
      pre,
      post,
      meanPre: mean(pre),
      meanPost: mean(post),
      medianPre: median(pre),
      medianPost: median(post),
      g: rq1ps.length ? normalizedGain(prePct, postPct) : NaN,
      test: rq1ps.length ? wilcoxonSignedRank(pre, post) : null,
      byObjective,
    },
    rq2: {
      predict: gP,
      watch: gW,
      medianPredict: median(gP),
      medianWatch: median(gW),
      meanDiff: mean(gP) - mean(gW),
      ci: bootstrapMeanDiff(gP, gW),
      test: mannWhitneyU(gP, gW),
    },
    rq3: {
      curves: curves(predict),
      confidence: { pre: confidenceRows(ps, 'pre'), post: confidenceRows(ps, 'post') },
      rules: ps.map((p) => p.rule).filter((x): x is string => Boolean(x)),
      checkpoint: { predict: cpP.share, watch: cpW.share, nPredict: cpP.n, nWatch: cpW.n },
    },
    rq4: { perStage, started: ps.length, completed: ps.filter((p) => p.completed).length, dropoff },
    forms: { A: scoresBy('A'), B: scoresBy('B'), test: mannWhitneyU(scoresBy('A'), scoresBy('B')), pairs },
  };
}

/** One row per participant, for R or Python (the ANCOVA: post ~ pre + condition). */
export function participantsCsv(ps: Participant[]): string {
  const cols = ['participant', 'simulated', 'condition', 'order', 'pre_form', 'pre', 'post_form', 'post', 'gain', ...SCORED_OBJECTIVES.flatMap((o) => [`pre_${o}`, `post_${o}`]), 'checkpoint', 'predictions', 'completed', 'furthest_stage', 'minutes'];
  const cell = (x: unknown) => {
    const s = x === null || x === undefined || (typeof x === 'number' && !Number.isFinite(x)) ? '' : String(x);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = ps.map((p) => {
    const lo = SCORED_OBJECTIVES.flatMap((o) => [p.pre?.byObjective[o]?.right ?? null, p.post?.byObjective[o]?.right ?? null]);
    return [p.id, p.simulated, p.condition, p.order, p.pre?.form ?? null, p.pre?.right ?? null, p.post?.form ?? null, p.post?.right ?? null, p.pre && p.post ? gain(p) : null, ...lo, p.checkpoint?.right ?? null, p.predictions, p.completed, p.furthest, p.minutes]
      .map(cell)
      .join(',');
  });
  return [cols.join(','), ...rows].join('\n') + '\n';
}

/** "Problem 6" for P06, for chart labels. */
export const problemLabel = (id: string) => `Problem ${problemNumber(id)}`;
