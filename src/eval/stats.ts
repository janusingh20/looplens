// Small, dependency free statistics for the evaluation plan (RQ1 to RQ4).
//
// Two sided tests use the normal approximation with a tie correction and a
// continuity correction: what R's wilcox.test does when the data have ties,
// and test scores out of 10 always do. eval.test.ts checks every function
// against SciPy's output for the same numbers.

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : NaN);

export function median(xs: number[]): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Average ranks, 1 based (tied values share the mean of their ranks), and the size of each group of ties. */
export function rank(xs: number[]): { ranks: number[]; ties: number[] } {
  const order = xs.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
  const ranks = new Array<number>(xs.length);
  const ties: number[] = [];
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    const r = (i + j + 2) / 2;
    for (let k = i; k <= j; k++) ranks[order[k][1]] = r;
    if (j > i) ties.push(j - i + 1);
    i = j + 1;
  }
  return { ranks, ties };
}

/** Complementary error function (Numerical Recipes erfcc, relative error under 1.2e-7). */
export function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? r : 2 - r;
}

/** Two sided p value for a standard normal z. */
export const pTwoSided = (z: number) => Math.min(1, erfc(Math.abs(z) / Math.SQRT2));

export interface SignedRank {
  /** pairs with a nonzero difference (zero differences are dropped, Wilcoxon's method) */
  n: number;
  zeros: number;
  wPlus: number;
  wMinus: number;
  z: number;
  p: number;
  /** matched pairs rank biserial correlation, from -1 to 1 (positive: scores went up) */
  r: number;
}

/** Wilcoxon signed rank test on paired scores (RQ1: pre test versus post test). */
export function wilcoxonSignedRank(before: number[], after: number[]): SignedRank {
  const d = after.map((a, i) => a - before[i]);
  const nz = d.filter((x) => x !== 0);
  const zeros = d.length - nz.length;
  const n = nz.length;
  if (n === 0) return { n, zeros, wPlus: 0, wMinus: 0, z: 0, p: 1, r: 0 };
  const { ranks, ties } = rank(nz.map(Math.abs));
  let wPlus = 0;
  let wMinus = 0;
  nz.forEach((x, i) => (x > 0 ? (wPlus += ranks[i]) : (wMinus += ranks[i])));
  const mu = (n * (n + 1)) / 4;
  const sigma = Math.sqrt((n * (n + 1) * (2 * n + 1)) / 24 - sum(ties.map((t) => t ** 3 - t)) / 48);
  const diff = wPlus - mu;
  const z = sigma > 0 ? (diff - 0.5 * Math.sign(diff)) / sigma : 0;
  return { n, zeros, wPlus, wMinus, z, p: sigma > 0 ? pTwoSided(z) : 1, r: (wPlus - wMinus) / (wPlus + wMinus) };
}

export interface RankSum {
  n1: number;
  n2: number;
  /** U for the first group: how often its values beat the second group's (ties count half) */
  u: number;
  z: number;
  p: number;
  /** rank biserial correlation, from -1 to 1 (positive: the first group tends higher) */
  r: number;
}

/** Mann Whitney U test on two independent groups (RQ2: Predict gains versus Watch gains; the form check). */
export function mannWhitneyU(a: number[], b: number[]): RankSum | null {
  const n1 = a.length;
  const n2 = b.length;
  if (!n1 || !n2) return null;
  const { ranks, ties } = rank([...a, ...b]);
  const u = sum(ranks.slice(0, n1)) - (n1 * (n1 + 1)) / 2;
  const big = n1 + n2;
  const sigma = Math.sqrt(((n1 * n2) / 12) * (big + 1 - sum(ties.map((t) => t ** 3 - t)) / (big * (big - 1))));
  const diff = u - (n1 * n2) / 2;
  const z = sigma > 0 ? (diff - 0.5 * Math.sign(diff)) / sigma : 0;
  return { n1, n2, u, z, p: sigma > 0 ? pTwoSided(z) : 1, r: (2 * u) / (n1 * n2) - 1 };
}

/** Hake's (1998) class average normalized gain from mean percent scores: (post minus pre) over (100 minus pre). */
export function normalizedGain(prePercent: number, postPercent: number): number {
  return prePercent >= 100 ? NaN : (postPercent - prePercent) / (100 - prePercent);
}

/** A small seeded random number generator (mulberry32), so every run of the page shows the same numbers. */
export function rng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Percentile bootstrap 95% interval for mean(a) minus mean(b). */
export function bootstrapMeanDiff(a: number[], b: number[], reps = 2000, seed = 6460): [number, number] | null {
  if (a.length < 2 || b.length < 2) return null;
  const rand = rng(seed);
  const resample = (xs: number[]) => {
    let s = 0;
    for (let i = 0; i < xs.length; i++) s += xs[Math.floor(rand() * xs.length)];
    return s / xs.length;
  };
  const diffs: number[] = [];
  for (let k = 0; k < reps; k++) diffs.push(resample(a) - resample(b));
  diffs.sort((x, y) => x - y);
  return [diffs[Math.floor(0.025 * reps)], diffs[Math.ceil(0.975 * reps) - 1]];
}

/** "p = .034", "p < .001" (APA style, no leading zero). */
export function formatP(p: number): string {
  if (!Number.isFinite(p)) return 'p not available';
  if (p < 0.001) return 'p < .001';
  return `p = ${p.toFixed(3).replace(/^0/, '')}`;
}

/** A correlation or gain with two decimals and no leading zero: ".42", "-.10". */
export const formatR = (r: number) => (Number.isFinite(r) ? r.toFixed(2).replace(/^(-?)0\./, '$1.') : 'n/a');
