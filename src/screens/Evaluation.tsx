import { useMemo, useState, type ReactNode } from 'react';
import { DesignNote } from '../components/bits';
import { PROBLEMS, problemNumber } from '../content/problems';
import { ALL_ITEMS } from '../content/tests';
import { analyze, MISCONCEPTIONS, participantsCsv, problemLabel, type CurvePoint, type Report } from '../eval/analyze';
import { parseLogFile, participantsFrom } from '../eval/participants';
import { simulatedStudy, SIM_PARTICIPANTS } from '../eval/simulate';
import { formatP, formatR, median } from '../eval/stats';
import { announce } from '../lib/announce';
import { readLog, type LogEvent } from '../lib/log';
import { href } from '../lib/route';
import type { MisconceptionId, Objective } from '../sim/types';
import { FROZEN_ON, VERSION } from '../version';

// The evaluation plan (proposal section 5, "the Evaluation file") and its
// analysis steps, run on a log: the simulated study, this browser, or files
// exported from other browsers.

type Source = 'sim' | 'local' | 'files';

const LO_NAME: Record<Objective, string> = {
  LO1: 'Phase order',
  LO2: 'How many passes',
  LO3: 'First, last, and ending values',
  LO4: 'Accumulator and output',
  LO5: 'Choose a header (transfer)',
};

const LO_EVIDENCE: Record<Objective, string> = {
  LO1: 'M3 curve; M3 errors on the tests',
  LO2: 'M1, M2, M5 curves; LO2 gain',
  LO3: 'M2, M4 curves; LO3 gain',
  LO4: 'LO4 gain; checkpoint output',
  LO5: 'LO5 gain; header checks',
};

const M_NAME: Record<MisconceptionId, string> = {
  M1: 'counts from the bound',
  M2: '< and <= treated alike',
  M3: 'phases out of order',
  M4: 'ends at the last body value',
  M5: 'body always runs once',
};

/** [1,2,3,5] becomes "1 to 3, 5" */
function ranges(ns: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < ns.length; ) {
    let j = i;
    while (j + 1 < ns.length && ns[j + 1] === ns[j] + 1) j++;
    out.push(j > i + 1 ? `${ns[i]} to ${ns[j]}` : j === i + 1 ? `${ns[i]}, ${ns[j]}` : `${ns[i]}`);
    i = j + 1;
  }
  return out.join(', ');
}

const pct = (x: number) => (Number.isFinite(x) ? `${Math.round(x)}%` : 'n/a');
const one = (x: number) => (Number.isFinite(x) ? (Math.round(x * 10) / 10).toString() : 'n/a');
const mins = (ms: number) => `${(ms / 60000).toFixed(1)} min`;

function alignment() {
  return (['LO1', 'LO2', 'LO3', 'LO4', 'LO5'] as Objective[]).map((o) => {
    const practice = PROBLEMS.filter((p) => p.role !== 'checkpoint' && p.objectives.includes(o)).map((p) => problemNumber(p.id));
    const checkpoint = PROBLEMS.some((p) => p.role === 'checkpoint' && p.objectives.includes(o));
    const items = o === 'LO1' ? ALL_ITEMS.filter((it) => it.signatures.some((s) => s.misconception === 'M3')) : ALL_ITEMS.filter((it) => it.objectives.includes(o));
    return { o, practice, checkpoint, items: items.map((it) => it.id) };
  });
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="eval-stat">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function Reading({ children }: { children: ReactNode }) {
  return (
    <p className="eval-reading">
      <strong>Reading a result:</strong> {children}
    </p>
  );
}

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

/** One line, read straight off the curve: where it starts, where it ends, and whether it fell. */
function curveSummary(pts: CurvePoint[]): { text: string; flat: boolean } {
  const ok = pts.filter((p) => Number.isFinite(p.rate));
  if (!ok.length) return { text: 'No chances in this data', flat: false };
  const first = ok[0];
  const last = ok[ok.length - 1];
  if (ok.length === 1) return { text: `${pct(100 * first.rate)} at its only chance`, flat: false };
  const flat = ok.length >= 3 && first.rate >= 0.1 && last.rate >= 0.75 * first.rate;
  return { text: `${pct(100 * first.rate)} at the 1st chance, ${pct(100 * last.rate)} at the ${ordinal(last.opportunity)}`, flat };
}

/** One small chart per misconception, all on the same scales, so each is labeled directly. */
function Panel({ m, pts, maxN }: { m: MisconceptionId; pts: CurvePoint[]; maxN: number }) {
  const W = 240;
  const H = 132;
  const L = 38;
  const R = 10;
  const T = 10;
  const B = 24;
  const x = (k: number) => L + (maxN === 1 ? (W - L - R) / 2 : ((k - 1) * (W - L - R)) / (maxN - 1));
  const y = (rate: number) => T + (1 - rate) * (H - T - B);
  const ok = pts.filter((p) => Number.isFinite(p.rate));
  const sum = curveSummary(pts);
  const label = `${m}, ${M_NAME[m]}: ${ok.length ? ok.map((p) => pct(100 * p.rate)).join(', ') : 'no data'}${ok.length ? `, at chances 1 to ${ok.length}` : ''}.`;
  return (
    <div className="eval-panel">
      <h4>
        {m} <span>{M_NAME[m]}</span>
      </h4>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {[0, 0.5, 1].map((g) => (
          <g key={g} className="grid">
            <line x1={L} x2={W - R} y1={y(g)} y2={y(g)} />
            <text x={L - 6} y={y(g) + 4} textAnchor="end">
              {Math.round(g * 100)}%
            </text>
          </g>
        ))}
        {[1, maxN].map((k) => (
          <text key={k} className="axis" x={x(k)} y={H - 6} textAnchor="middle">
            {k}
          </text>
        ))}
        {ok.length > 1 && <polyline className="line" points={ok.map((p) => `${x(p.opportunity)},${y(p.rate)}`).join(' ')} />}
        {ok.map((p) => (
          <circle key={p.opportunity} className="dot" cx={x(p.opportunity)} cy={y(p.rate)} r={3.5} />
        ))}
      </svg>
      <p className="eval-panel-sum">
        {sum.text}
        {sum.flat && <strong className="eval-flag">Flat: review these messages</strong>}
      </p>
    </div>
  );
}

function Curves({ curves }: { curves: Record<MisconceptionId, CurvePoint[]> }) {
  const maxN = Math.max(1, ...MISCONCEPTIONS.map((m) => curves[m].length));
  return (
    <figure className="eval-chart">
      <div className="eval-multiples">
        {MISCONCEPTIONS.map((m) => (
          <Panel key={m} m={m} pts={curves[m]} maxN={maxN} />
        ))}
      </div>
      <figcaption>
        Learning curves: the share of Predict participants who showed each misconception at their 1st, 2nd, 3rd chance, and so on (a chance is a problem written to expose it). Falling means the feedback is working; a flat curve flags that misconception's messages. All five use the same scales.
      </figcaption>
      <details className="eval-details">
        <summary>Show the numbers</summary>
        <div className="table-scroll">
          <table className="simple eval-table">
            <thead>
              <tr>
                <th scope="col">Misconception</th>
                <th scope="col">Chances, in order (errors out of participants)</th>
              </tr>
            </thead>
            <tbody>
              {MISCONCEPTIONS.map((m) => (
                <tr key={m}>
                  <th scope="row">
                    {m} <span className="hint">{M_NAME[m]}</span>
                  </th>
                  <td>{curves[m].length ? curves[m].map((p) => `${problemLabel(p.problem)}: ${p.errors} of ${p.n}`).join('; ') : 'No data'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

function Results({ r }: { r: Report }) {
  const t1 = r.rq1.test;
  const t2 = r.rq2.test;
  const maxStage = Math.max(1, ...r.rq4.perStage.map((s) => s.median));
  const big = r.forms.pairs.filter((p) => p.a !== null && p.b !== null && Math.abs(p.a - p.b) >= 0.25);
  return (
    <>
      <article className="eval-card" aria-labelledby="rq1">
        <h3 id="rq1">RQ1: Do Predict learners improve?</h3>
        {r.rq1.n === 0 ? (
          <p className="empty">Needs at least one Predict participant who finished both tests.</p>
        ) : (
          <>
            <dl className="eval-stats">
              <Stat label="Participants" value={`${r.rq1.n} in Predict with both tests${r.rq1.ceiling ? `, plus ${r.rq1.ceiling} at the ceiling, set aside` : ''}`} />
              <Stat label="Median score" value={`${one(r.rq1.medianPre)} before, ${one(r.rq1.medianPost)} after (out of 10)`} />
              <Stat label="Wilcoxon signed rank" value={t1 && t1.n >= 6 ? `z = ${t1.z.toFixed(2)}, ${formatP(t1.p)}, rank biserial r = ${formatR(t1.r)}` : 'Needs 6 or more people whose score changed'} />
              <Stat label="Normalized gain" value={`g = ${formatR(r.rq1.g)} (Hake 1998)`} />
            </dl>
            <div className="table-scroll">
              <table className="simple eval-table">
                <caption>Mean score by objective, Predict</caption>
                <thead>
                  <tr>
                    <th scope="col">Objective</th>
                    <th scope="col" className="num">Pre test (% right)</th>
                    <th scope="col" className="num">Post test (% right)</th>
                  </tr>
                </thead>
                <tbody>
                  {r.rq1.byObjective.map((b) => (
                    <tr key={b.objective}>
                      <th scope="row">
                        {b.objective} {LO_NAME[b.objective]}
                      </th>
                      <td className="num">{Number.isFinite(b.pre) ? Math.round(b.pre) : 'n/a'}</td>
                      <td className="num">{Number.isFinite(b.post) ? Math.round(b.post) : 'n/a'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <Reading>a gain shows short term learning, but not yet its cause. That is RQ2.</Reading>
      </article>

      <article className="eval-card" aria-labelledby="rq2">
        <h3 id="rq2">RQ2: More than Watch learners?</h3>
        {!t2 ? (
          <p className="empty">Needs Predict and Watch participants who finished both tests.</p>
        ) : (
          <dl className="eval-stats">
            <Stat label="Median gain" value={`Predict ${one(r.rq2.medianPredict)} (n = ${r.rq2.predict.length}), Watch ${one(r.rq2.medianWatch)} (n = ${r.rq2.watch.length}) points`} />
            <Stat label="Mann Whitney U on gains" value={`U = ${t2.u}, z = ${t2.z.toFixed(2)}, ${formatP(t2.p)}, rank biserial r = ${formatR(t2.r)}`} />
            <Stat label="Mean difference" value={`${one(r.rq2.meanDiff)} points, 95% bootstrap interval ${r.rq2.ci ? `${one(r.rq2.ci[0])} to ${one(r.rq2.ci[1])}` : 'n/a'}`} />
            <Stat label="ANCOVA" value={<>Post test with pre test as covariate, in R from the CSV below: <code className="ic">lm(post ~ pre + condition)</code></>} />
          </dl>
        )}
        <Reading>Predict ahead of Watch points to prediction and feedback. With about 15 per group only large effects (d near 1.0) are detectable, so a null result is inconclusive.</Reading>
      </article>

      <article className="eval-card" aria-labelledby="rq3">
        <h3 id="rq3">RQ3: Which misconceptions fade?</h3>
        {r.predict === 0 ? <p className="empty">Needs Predict participants: Watch makes no predictions.</p> : <Curves curves={r.rq3.curves} />}
        <div className="table-scroll">
          <table className="simple eval-table">
            <caption>Wrong test answers by confidence. A confident error with a misconception's signature points to a stable misconception; an unsure one to a gap.</caption>
            <thead>
              <tr>
                <th scope="col">Wrong answer</th>
                <th scope="col" className="num">Pre test, sure</th>
                <th scope="col" className="num">Pre test, unsure</th>
                <th scope="col" className="num">Post test, sure</th>
                <th scope="col" className="num">Post test, unsure</th>
              </tr>
            </thead>
            <tbody>
              {r.rq3.confidence.pre.map((row, k) => {
                const post = r.rq3.confidence.post[k];
                return (
                  <tr key={row.label}>
                    <th scope="row">
                      {row.label} {row.label in M_NAME && <span className="hint">{M_NAME[row.label as MisconceptionId]}</span>}
                    </th>
                    <td className="num">{row.confident}</td>
                    <td className="num">{row.unsure}</td>
                    <td className="num">{post.confident}</td>
                    <td className="num">{post.unsure}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <dl className="eval-stats">
          <Stat label="Checkpoint, no trace table (A2)" value={`Predict ${pct(100 * r.rq3.checkpoint.predict)} right (n = ${r.rq3.checkpoint.nPredict}), Watch ${pct(100 * r.rq3.checkpoint.watch)} (n = ${r.rq3.checkpoint.nWatch})`} />
          <Stat label="Written rules" value={r.rq3.rules.length ? `${r.rq3.rules.length} collected, scored by hand as correct, partial, or wrong` : 'None in this data (simulated participants do not write rules)'} />
        </dl>
        {r.rq3.rules.length > 0 && (
          <ul className="eval-rules">
            {r.rq3.rules.slice(0, 5).map((t, k) => (
              <li key={k}>{t}</li>
            ))}
          </ul>
        )}
        <Reading>a flat curve or a confident error flags that misconception's feedback message for redesign.</Reading>
      </article>

      <article className="eval-card" aria-labelledby="rq4">
        <h3 id="rq4">RQ4: Does the interface get in the way?</h3>
        <dl className="eval-stats">
          <Stat label="Finished" value={`${r.rq4.completed} of ${r.rq4.started} participants`} />
          <Stat label="Where the others stopped" value={r.rq4.dropoff.length ? r.rq4.dropoff.map((d) => `${d.label} (${d.count})`).join('; ') : 'Nobody stopped early'} />
        </dl>
        {r.rq4.perStage.length > 0 && (
          <ul className="eval-bars" aria-label="Median time on each screen">
            {r.rq4.perStage.map((s) => (
              <li key={s.stage}>
                <span className="bar-label">{s.label.replace(/^Problem (\d+):.*$/, 'Problem $1').replace(/^Warm up:.*$/, 'Warm up')}</span>
                <span className="bar-track" aria-hidden="true">
                  <span className="bar" style={{ width: `${(100 * s.median) / maxStage}%` }} />
                </span>
                <span className="bar-value">
                  {mins(s.median)} <span className="hint">n = {s.n}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <Reading>a drop off spike or an unusually slow problem marks a barrier to fix first.</Reading>
      </article>

      <article className="eval-card" aria-labelledby="forms">
        <h3 id="forms">Form check: are Form A and Form B equally hard?</h3>
        {r.forms.test ? (
          <>
            <dl className="eval-stats">
              <Stat label="Pre test scores" value={`Form A median ${one(median(r.forms.A))} (n = ${r.forms.A.length}), Form B median ${one(median(r.forms.B))} (n = ${r.forms.B.length})`} />
              <Stat label="Mann Whitney U" value={`U = ${r.forms.test.u}, ${formatP(r.forms.test.p)}`} />
              <Stat label="Item pairs far apart" value={big.length ? big.map((p) => `pair ${p.n} (A${p.n} ${pct(100 * (p.a as number))}, B${p.n} ${pct(100 * (p.b as number))})`).join('; ') : 'None differ by 25 points or more'} />
            </dl>
          </>
        ) : (
          <p className="empty">Needs pre tests on both forms.</p>
        )}
        <Reading>uses the pre test only, so practice can't hide a harder form. Counterbalancing already cancels a small overall difference; a pair far apart gets rewritten before the study.</Reading>
      </article>
    </>
  );
}

export function Evaluation() {
  const [source, setSource] = useState<Source>('sim');
  const [files, setFiles] = useState<{ names: string[]; events: LogEvent[] } | null>(null);
  const [fileError, setFileError] = useState('');
  const sim = useMemo(simulatedStudy, []);
  const local = useMemo(readLog, [source]);
  const events = source === 'sim' ? sim : source === 'local' ? local : (files?.events ?? []);
  const ps = useMemo(() => participantsFrom(events), [events]);
  const report = useMemo(() => analyze(ps), [ps]);
  const rows = useMemo(alignment, []);

  const pick = (s: Source) => {
    setSource(s);
    announce(s === 'sim' ? 'Showing the simulated study.' : s === 'local' ? "Showing this browser's log." : 'Showing exported logs.');
  };

  const load = async (list: FileList | null) => {
    if (!list || !list.length) return;
    try {
      const all: LogEvent[] = [];
      for (const f of Array.from(list)) all.push(...parseLogFile(await f.text()));
      setFiles({ names: Array.from(list, (f) => f.name), events: all });
      setFileError('');
      announce(`Loaded ${all.length} events from ${list.length} file${list.length === 1 ? '' : 's'}.`);
    } catch (e) {
      const msg = e instanceof Error && e.message.startsWith('This file') ? e.message : 'One of the files could not be read as JSON.';
      setFileError(msg);
      announce(msg);
    }
  };

  const download = () => {
    const blob = new Blob([participantsCsv(ps)], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = source === 'sim' ? 'looplens-participants-simulated.csv' : 'looplens-participants.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <main className="page eval" id="main">
      <h1>Evaluation plan</h1>
      <p className="lede">How LoopLens would be evaluated, and the analysis that runs on its logs. No study runs this term: this is the plan for the final report, and every step of it is built, from the study link to the statistics at the bottom of this page.</p>
      <p className="eval-version">
        <strong>Version {VERSION}, frozen for evaluation</strong> on {FROZEN_ON}. The problems, feedback messages, and test items stay exactly as they are while data is collected, so every participant gets the same LoopLens.
      </p>
      <DesignNote cite="Campbell and Stanley 1963">A frozen version keeps the treatment the same for everyone, so a change to the tool can't pass for a learning effect (the instrumentation threat).</DesignNote>

      <section className="bank-section" aria-labelledby="design">
        <h2 id="design">The design</h2>
        <p>
          A randomized comparison of two versions, each with a pre test and a post test. <strong>Predict</strong> is LoopLens as built. <strong>Watch</strong> shows the same problems and the same trace table, one click at a time, with no predictions and no feedback. Only the engagement differs, so a difference in learning points to prediction and feedback.
        </p>
        <ol className="eval-flow">
          <li>
            <strong>Study link</strong>
            <span>
              <code className="ic">LoopLens.html?study</code> assigns Predict or Watch at random, once per browser
            </span>
          </li>
          <li>
            <strong>Pre test</strong>
            <span>Form A or B, at random, with a confidence rating per item</span>
          </li>
          <li>
            <strong>Warm up and 14 problems</strong>
            <span>Predict: predictions with feedback. Watch: step through.</span>
          </li>
          <li>
            <strong>Post test</strong>
            <span>The other form</span>
          </li>
          <li>
            <strong>Your rule</strong>
            <span>The counting rule, in their own words</span>
          </li>
        </ol>
        <ul className="facts">
          <li>Participants: 20 to 40 novice adults, through CS1 instructors, online Java learner communities, and personal contacts. Anyone at 90% or more on the pre test is analyzed separately (a ceiling score).</li>
          <li>Everything is logged automatically and without names, so nobody fills in a separate survey. Watch participants get the full version afterwards.</li>
          <li>An IRB protocol comes before any data from outside the class.</li>
        </ul>
        <DesignNote cite="Naps 2002; Chi and Wylie 2014">Predict and Watch differ only in engagement: the step from watching (passive) to predicting with feedback (active and constructive).</DesignNote>
      </section>

      <section className="bank-section" aria-labelledby="questions">
        <h2 id="questions">Questions and analyses</h2>
        <div className="table-scroll">
          <table className="simple eval-table">
            <thead>
              <tr>
                <th scope="col">Question</th>
                <th scope="col">Data</th>
                <th scope="col">Analysis</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">RQ1: Do Predict learners improve?</th>
                <td>Pre and post test (A3)</td>
                <td>Wilcoxon signed rank test, rank biserial effect size, normalized gain g</td>
              </tr>
              <tr>
                <th scope="row">RQ2: More than Watch learners?</th>
                <td>Pre and post test, both groups</td>
                <td>ANCOVA on the post test with the pre test as covariate, or Mann Whitney U on gains if its assumptions fail; α = .05 with 95% intervals</td>
              </tr>
              <tr>
                <th scope="row">RQ3: Which misconceptions fade?</th>
                <td>Tagged predictions (A1), confidence ratings, written rules</td>
                <td>Error rate for M1 to M5 by practice opportunity (learning curves); sure versus unsure test errors; rules scored correct, partial, or wrong</td>
              </tr>
              <tr>
                <th scope="row">RQ4: Does the interface get in the way?</th>
                <td>Time per screen, where people stop, completion</td>
                <td>Median time per screen; completion rate and drop off counts by screen</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="bank-section" aria-labelledby="alignment">
        <h2 id="alignment">Alignment</h2>
        <p>
          Every objective is practiced, assessed, and backed by evidence below. The assessments are the predictions during practice (A1), the checkpoint (A2), and the pre and post test (A3), whose items are named by form: A1 to A10 and B1 to B10. The items are in the <a href={href({ name: 'bank' })}>problem bank</a> with their keys.
        </p>
        <div className="table-scroll">
          <table className="simple eval-table eval-align">
            <thead>
              <tr>
                <th scope="col">Objective</th>
                <th scope="col">Practiced in</th>
                <th scope="col">Assessed by</th>
                <th scope="col">Evidence on this page</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.o}>
                  <th scope="row">
                    {row.o} {LO_NAME[row.o]}
                  </th>
                  <td>{row.o === 'LO1' ? `Warm up; phase questions in problems ${ranges(row.practice)}` : `Problems ${ranges(row.practice)}`}</td>
                  <td>
                    Practice (A1){row.checkpoint ? ', checkpoint (A2)' : ''}, test items{' '}
                    {row.items.map((id, k) => (
                      <span key={id}>
                        <code className="ic">{id}</code>
                        {k < row.items.length - 1 ? ' ' : ''}
                      </span>
                    ))}
                    {row.o === 'LO1' && <span className="hint"> (read from M3 signatures)</span>}
                  </td>
                  <td>{LO_EVIDENCE[row.o]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <DesignNote cite="Biggs 1996; Anderson and Krathwohl 2001">Constructive alignment: objective, practice, and assessment line up. LO2 to LO5 are at the apply level, and so are the items that test them.</DesignNote>
      </section>

      <section className="bank-section" aria-labelledby="analysis">
        <h2 id="analysis">The analysis</h2>
        <p>The same code reads any LoopLens log and runs every step of the plan. Pick the data:</p>
        <fieldset className="eval-source">
          <legend className="sr-only">Data for the analysis</legend>
          {(
            [
              ['sim', `Simulated study (${SIM_PARTICIPANTS} made up participants)`],
              ['local', "This browser's log"],
              ['files', 'Exported logs'],
            ] as [Source, string][]
          ).map(([s, label]) => (
            <label key={s} className={source === s ? 'is-on' : ''}>
              <input type="radio" name="eval-source" value={s} checked={source === s} onChange={() => pick(s)} />
              {label}
            </label>
          ))}
        </fieldset>

        {source === 'sim' && (
          <div className="eval-banner" role="note">
            <strong>Simulated data, not results.</strong> These participants are made up by <code className="ic">src/eval/simulate.ts</code> to check that every step runs end to end. The simulation assumes feedback repairs a misconception more often than watching does, so any Predict advantage below comes from that assumption, not from LoopLens.
          </div>
        )}
        {source === 'local' && (
          <p className="eval-note">
            Everything this browser has logged: {ps.length === 1 ? '1 participant' : `${ps.length} participants`} ("Start over" begins a new one). Download the raw log from the <a href={href({ name: 'bank' })}>problem bank</a>.
          </p>
        )}
        {source === 'files' && (
          <div className="eval-files">
            <label className="btn" htmlFor="eval-file">
              Choose log files (JSON)
            </label>
            <input id="eval-file" className="sr-only" type="file" accept=".json,application/json" multiple onChange={(e) => void load(e.target.files)} />
            <p className="hint">One file per browser, from the problem bank's "Download as JSON". Files are read here and never uploaded.</p>
            {files && (
              <p className="eval-note">
                {files.names.length} file{files.names.length === 1 ? '' : 's'}, {files.events.length} events, {ps.length} participants.
              </p>
            )}
            {fileError && (
              <p className="field-err" role="alert">
                {fileError}
              </p>
            )}
          </div>
        )}

        {report.n === 0 ? (
          <p className="empty">No participants in this data yet. A participant appears once they start the pre test or a problem.</p>
        ) : (
          <>
            <dl className="eval-stats eval-summary">
              <Stat label="Participants" value={report.n} />
              <Stat label="Predict" value={report.predict} />
              <Stat label="Watch" value={report.watch} />
              <Stat label="Finished" value={report.rq4.completed} />
            </dl>
            <Results r={report} />
            <div className="row-actions eval-download">
              <button type="button" className="btn" onClick={download}>
                Download one row per participant (CSV)
              </button>
              <span className="hint">For R or Python: the ANCOVA and anything else, from the same numbers.</span>
            </div>
          </>
        )}
        <DesignNote cite="Proposal, Table 3">Each analysis answers one research question, with how a result would be read decided before any data comes in.</DesignNote>
      </section>

      <section className="bank-section" aria-labelledby="limits">
        <h2 id="limits">What it won't tell us</h2>
        <ul className="facts">
          <li>Retention: the post test comes right after practice.</li>
          <li>Behavior: whether learners use it in their own code (Kirkpatrick level 3). This study measures learning, level 2.</li>
          <li>Small and moderate effects: with 20 to 40 people, only large ones show.</li>
          <li>Typical students: volunteers may be more engaged than most, partly from novelty (Clark 1983).</li>
          <li>How it felt: there is no survey (reaction, level 1). Sessions are unproctored, though times help flag anyone who ran the code.</li>
        </ul>
      </section>
    </main>
  );
}
