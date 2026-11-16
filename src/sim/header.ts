// Header problems (LO5): the learner writes the check, LoopLens runs it.
//
// A check is accepted when the loop it makes runs the body with exactly the
// target values, so `i <= 12`, `i < 15`, and `i != 15` all count for 3, 6, 9,
// 12. A wrong check is explained by what it actually does: one pass short,
// one pass extra, never starting, or never stopping.

import { applyUpdate } from './simulate';
import type { LoopUpdate, MisconceptionId } from './types';

export type CheckOp = '<' | '<=' | '>' | '>=' | '!=' | '==';

export interface ParsedCheck {
  op: CheckOp;
  bound: number;
  /** normalized text, e.g. "i <= 12" */
  text: string;
}

export interface HeaderTarget {
  v: string;
  start: number;
  update: LoopUpdate;
  values: number[];
}

/** Passes after which a learner's loop counts as never stopping. */
export const HEADER_CAP = 40;

const FLIP: Record<CheckOp, CheckOp> = { '<': '>', '<=': '>=', '>': '<', '>=': '<=', '!=': '!=', '==': '==' };

/** Read a check like `i <= 12`, `12 >= i`, or `(i < 15);`. Returns an error message for anything else. */
export function parseCheck(raw: string, v: string): ParsedCheck | { error: string } {
  let s = raw.trim();
  if (!s) return { error: `Type a check, like \`${v} <= 12\`.` };
  s = s.replace(/;\s*$/, '').trim();
  while (s.startsWith('(') && s.endsWith(')')) s = s.slice(1, -1).trim();
  if (/&&|\|\|/.test(s)) return { error: `Keep it to one comparison, like \`${v} < 15\`.` };
  const num = '([+-]?\\d+)';
  const op = '(<=|>=|==|!=|<|>)';
  const name = '([A-Za-z_][A-Za-z0-9_]*)';
  const left = new RegExp(`^${name}\\s*${op}\\s*${num}$`).exec(s);
  const right = new RegExp(`^${num}\\s*${op}\\s*${name}$`).exec(s);
  let parsed: { op: CheckOp; bound: number; who: string } | null = null;
  if (left) parsed = { who: left[1], op: left[2] as CheckOp, bound: Number(left[3]) };
  else if (right) parsed = { who: right[3], op: FLIP[right[2] as CheckOp], bound: Number(right[1]) };
  if (!parsed) {
    if (/^[A-Za-z_]\w*\s*=\s*[+-]?\d+$/.test(s)) return { error: `\`=\` stores a value. To compare, use \`<\`, \`<=\`, \`>\`, \`>=\`, \`==\`, or \`!=\`.` };
    return { error: `Write the check as the loop variable, a comparison, and a whole number, like \`${v} <= 12\`.` };
  }
  if (parsed.who !== v) return { error: `Use the loop variable \`${v}\` in the check.` };
  if (!Number.isSafeInteger(parsed.bound) || Math.abs(parsed.bound) > 1_000_000) return { error: 'Use a smaller whole number.' };
  return { op: parsed.op, bound: parsed.bound, text: `${v} ${parsed.op} ${parsed.bound}` };
}

export function holds(i: number, op: CheckOp, bound: number): boolean {
  switch (op) {
    case '<':
      return i < bound;
    case '<=':
      return i <= bound;
    case '>':
      return i > bound;
    case '>=':
      return i >= bound;
    case '!=':
      return i !== bound;
    case '==':
      return i === bound;
  }
}

export interface CheckRun {
  /** values of the loop variable the body sees */
  values: number[];
  /** true when the loop was still running after HEADER_CAP passes */
  infinite: boolean;
  /** the value in the check that ended the loop (meaningless when infinite) */
  finalI: number;
}

export function runCheck(start: number, update: LoopUpdate, op: CheckOp, bound: number, cap = HEADER_CAP): CheckRun {
  const values: number[] = [];
  let i = start;
  while (holds(i, op, bound)) {
    if (values.length >= cap) return { values, infinite: true, finalI: i };
    values.push(i);
    i = applyUpdate(i, update);
  }
  return { values, infinite: false, finalI: i };
}

const up = (u: LoopUpdate) => u.kind === 'inc' || u.kind === 'add' || (u.kind === 'mul' && u.by > 1);

export interface HeaderVerdict {
  correct: boolean;
  check: string;
  run: CheckRun;
  variant: 'header.right' | 'header.oneShort' | 'header.oneExtra' | 'header.zero' | 'header.infinite' | 'header.other';
  misconception: MisconceptionId | null;
  /** one line summary; `backticks` mark code */
  headline: string;
  /** the full explanation */
  message: string;
}

const list = (xs: number[]) => xs.join(', ');
const same = (a: number[], b: number[]) => a.length === b.length && a.every((x, k) => x === b[k]);

/** A few other checks that produce exactly the target values (shown after a right answer). */
export function otherChecks(t: HeaderTarget, exclude = ''): string[] {
  const last = t.values[t.values.length - 1];
  const next = applyUpdate(last, t.update);
  const v = t.v;
  const c = up(t.update) ? [`${v} <= ${last}`, `${v} < ${next}`, `${v} != ${next}`] : [`${v} >= ${last}`, `${v} > ${next}`, `${v} != ${next}`];
  return c.filter((x) => {
    const p = parseCheck(x, v);
    return !('error' in p) && p.text !== exclude && same(runCheck(t.start, t.update, p.op, p.bound).values, t.values);
  });
}

export function judgeHeader(t: HeaderTarget, c: ParsedCheck): HeaderVerdict {
  const run = runCheck(t.start, t.update, c.op, c.bound);
  const v = t.v;
  const target = t.values;
  const last = target[target.length - 1];
  const got = run.values;
  const base = { check: c.text, run };
  const ends = `\`${run.finalI} ${c.op} ${c.bound}\``;

  if (!run.infinite && same(got, target)) {
    return {
      ...base,
      correct: true,
      variant: 'header.right',
      misconception: null,
      headline: `Right: the body runs with \`${v}\` = ${list(got)}.`,
      message: `Right. \`${c.text}\` lets the body run with \`${v}\` = ${list(got)}. Then \`${v}\` becomes ${run.finalI}, ${ends} is false, and the loop stops.`,
    };
  }
  if (run.infinite) {
    return {
      ...base,
      correct: false,
      variant: 'header.infinite',
      misconception: null,
      headline: `\`${c.text}\` never turns false, so this loop would never stop.`,
      message: `\`${c.text}\` never turns false here: \`${v}\` goes ${list(got.slice(0, 5))}, and so on, and the check stays true. LoopLens stopped it after ${HEADER_CAP} passes. The check has to turn false right after ${last}.`,
    };
  }
  if (got.length === 0) {
    return {
      ...base,
      correct: false,
      variant: 'header.zero',
      misconception: null,
      headline: `The first check, \`${t.start} ${c.op} ${c.bound}\`, is already false, so the body never runs.`,
      message: `The first check, \`${t.start} ${c.op} ${c.bound}\`, is already false, so the body never runs. The check has to be true while \`${v}\` is ${target[0]}, and turn false only after ${last}.`,
    };
  }
  const strictAtLast = (c.op === '<' || c.op === '>') && c.bound === last;
  if (got.length === target.length - 1 && same(got, target.slice(0, -1))) {
    const fix = up(t.update) ? `\`${v} <= ${last}\`` : `\`${v} >= ${last}\``;
    return {
      ...base,
      correct: false,
      variant: 'header.oneShort',
      misconception: strictAtLast ? 'M2' : null,
      headline: `One pass short: the body never runs with \`${v}\` = ${last}.`,
      message: strictAtLast
        ? `Your check runs the body with \`${v}\` = ${list(got)}, one pass short. When \`${v}\` reaches ${last}, \`${last} ${c.op} ${c.bound}\` is false: \`${c.op}\` stops before the bound. To let ${last} through, use ${fix}.`
        : `Your check runs the body with \`${v}\` = ${list(got)}, one pass short. When \`${v}\` is ${last}, \`${last} ${c.op} ${c.bound}\` is already false. The check has to stay true for ${last}, for example ${fix}.`,
    };
  }
  const extra = got[got.length - 1];
  const inclusiveAtExtra = (c.op === '<=' || c.op === '>=') && c.bound === extra;
  if (got.length === target.length + 1 && same(got.slice(0, -1), target)) {
    return {
      ...base,
      correct: false,
      variant: 'header.oneExtra',
      misconception: inclusiveAtExtra ? 'M2' : null,
      headline: `One pass extra: the body also runs with \`${v}\` = ${extra}.`,
      message: inclusiveAtExtra
        ? `Your check runs the body with \`${v}\` = ${list(got)}, one pass extra. \`${c.op}\` lets the bound itself through, so \`${extra} ${c.op} ${c.bound}\` is true. The check has to turn false at ${extra}, for example \`${v} ${c.op === '<=' ? '<' : '>'} ${extra}\`.`
        : `Your check runs the body with \`${v}\` = ${list(got)}, one pass extra. \`${extra} ${c.op} ${c.bound}\` is still true. The check has to turn false at ${extra}.`,
    };
  }
  return {
    ...base,
    correct: false,
    variant: 'header.other',
    misconception: null,
    headline: `Your check runs the body with \`${v}\` = ${list(got)}.`,
    message: `Your check runs the body with \`${v}\` = ${list(got)}. The target is ${list(target)}: true while \`${v}\` is ${target[0]} through ${last}, then false.`,
  };
}
