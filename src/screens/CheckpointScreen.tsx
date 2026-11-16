import { useEffect, useRef, useState } from 'react';
import { CheckIcon, DesignNote, Rich, SettleButton } from '../components/bits';
import { Explanation } from '../components/Feedback';
import { StaticTrace } from '../components/Ledger';
import { PROBLEMS, problemNumber } from '../content/problems';
import { entryComplete, type CheckpointEntry } from '../lib/journey';
import { href } from '../lib/route';
import { displayText } from '../sim/codegen';
import { diagnoseCount, diagnoseFinal, diagnoseValue } from '../sim/diagnose';
import { simulate } from '../sim/simulate';
import type { MisconceptionId, Problem, Verdict } from '../sim/types';
import { SnippetCode } from './TestScreen';

// The checkpoint (A2): three problems on your own with no trace table and no
// feedback until all three are submitted. Immediate feedback stays in
// practice, where novices need it (Shute 2008); here the learner retrieves
// the rules alone first (Roediger and Karpicke 2006), then sees every answer
// explained at once.

export const CHECKPOINT: string[] = PROBLEMS.filter((p) => p.role === 'checkpoint').map((p) => p.id);

export type CpQuestion = 'count' | 'final' | 'output';

export const CP_QUESTIONS: { key: CpQuestion; label: (p: Problem) => string; kind: 'number' | 'text'; short: (p: Problem) => string }[] = [
  { key: 'count', label: () => 'How many times does the body run?', kind: 'number', short: () => 'Passes' },
  { key: 'final', label: (p) => `The loop ends when a check is false. What is \`${p.v}\` in that check?`, kind: 'number', short: (p) => `\`${p.v}\` in the last check` },
  { key: 'output', label: () => 'What does the program print?', kind: 'text', short: () => 'Output' },
];

/** Diagnose one checkpoint answer with the same buggy rules as the step feedback. */
export function judgeCheckpoint(p: Problem, q: CpQuestion, raw: string): Verdict {
  const t = simulate(p);
  if (q === 'count') return diagnoseCount(p, t, parseInt(raw, 10));
  if (q === 'final') return diagnoseFinal(p, t, parseInt(raw, 10));
  return diagnoseValue(p, t, t.rows.length - 1, { kind: 'text', value: raw });
}

const empty: CheckpointEntry = { count: '', final: '', output: '' };

export function CheckpointScreen({
  p,
  entry,
  submitted,
  onChange,
  onNext,
  onSubmit,
  tryMode = false,
}: {
  p: Problem;
  entry: CheckpointEntry | undefined;
  submitted: boolean;
  onChange: (e: CheckpointEntry) => void;
  onNext: () => void;
  onSubmit: () => void;
  /** a single problem tried from the problem bank: results right after it */
  tryMode?: boolean;
}) {
  const k = CHECKPOINT.indexOf(p.id);
  const lastOne = tryMode || k === CHECKPOINT.length - 1;
  const e = entry ?? empty;
  const [err, setErr] = useState('');
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!submitted) first.current?.focus({ preventScroll: true });
  }, [p.id, submitted]);

  const go = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!entryComplete(e)) {
      setErr('Answer all three. A best guess is fine.');
      return;
    }
    for (const q of CP_QUESTIONS) {
      if (q.kind === 'number' && !/^[+-]?\d+$/.test(e[q.key].trim())) {
        setErr('Type whole numbers for the first two, like 4 or -2.');
        return;
      }
    }
    setErr('');
    if (lastOne) onSubmit();
    else onNext();
  };

  return (
    <main className="page checkpoint" id="main">
      <p className="test-count">{tryMode ? 'A checkpoint problem' : `Checkpoint, problem ${k + 1} of ${CHECKPOINT.length}`}</p>
      <h1>{p.title}</h1>
      <p className="lede">
        {tryMode ? 'On your own, with no trace table. Answer all three, then check them.' : "On your own, with no trace table. Feedback waits until you've answered all three checkpoint problems, then you see every answer explained."}
      </p>
      <div className="cp-grid">
        <SnippetCode code={displayText(p)} label={`Java code for checkpoint problem ${k + 1}`} />
        <form className="cp-form" onSubmit={go} noValidate>
          {CP_QUESTIONS.map((q, n) => (
            <div className="cp-field" key={q.key}>
              <label htmlFor={`cp-${p.id}-${q.key}`}>
                <span className="cp-n">{n + 1}</span>
                <span>
                  <Rich text={q.label(p)} />
                </span>
              </label>
              <input
                ref={n === 0 ? first : undefined}
                id={`cp-${p.id}-${q.key}`}
                className="typed-input"
                type="text"
                inputMode={q.kind === 'number' ? 'numeric' : 'text'}
                autoComplete="off"
                spellCheck={false}
                readOnly={submitted}
                value={e[q.key]}
                size={q.kind === 'number' ? 5 : 12}
                onKeyDown={(ev) => {
                  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
                  if (ev.key.length === 1 && q.kind === 'number' && !/[0-9+-]/.test(ev.key)) ev.preventDefault();
                }}
                onChange={(ev) => {
                  onChange({ ...e, [q.key]: ev.target.value });
                  setErr('');
                }}
              />
            </div>
          ))}
          {err && (
            <p className="field-err" role="alert">
              {err}
            </p>
          )}
          {submitted ? (
            tryMode ? null : (
              <p>
                <a className="btn btn-primary" href={href({ name: 'checkpoint' })}>
                  See the checkpoint results
                </a>
              </p>
            )
          ) : (
            <div className="row-actions">
              <button type="submit" className="btn btn-primary">
                {tryMode ? 'Check my answers' : lastOne ? 'Submit the checkpoint' : 'Next checkpoint problem'}
              </button>
              {k > 0 && !tryMode && (
                <a className="btn-quiet" href={href({ name: 'problem', index: problemNumber(CHECKPOINT[k - 1]) })}>
                  Back
                </a>
              )}
            </div>
          )}
        </form>
      </div>
      <DesignNote cite="Shute 2008; Roediger and Karpicke 2006">Practice gives feedback on every step, as novices need on a procedural task. The checkpoint holds it to the end, so the learner retrieves the rules alone first.</DesignNote>
      <DesignNote cite="Proposal, A2">Evidence A2: passes, the value that ends the loop, and the output, scored with the same buggy rules as practice.</DesignNote>
    </main>
  );
}

export function CheckpointResults({
  entries,
  submitted,
  brief,
  onNext,
  only,
  nextLabel = 'Start the post test',
  embedded = false,
}: {
  entries: Record<string, CheckpointEntry>;
  submitted: boolean;
  brief: MisconceptionId[];
  onNext: () => void;
  /** show only these problems (a single problem tried from the bank) */
  only?: string[];
  nextLabel?: string;
  /** rendered inside another page: no main landmark or page title */
  embedded?: boolean;
}) {
  if (!submitted) {
    const open = CHECKPOINT.find((id) => !entryComplete(entries[id])) ?? CHECKPOINT[0];
    return (
      <main className="page" id="main">
        <h1>Checkpoint results</h1>
        <p className="lede">The results show up after you answer all three checkpoint problems.</p>
        <p>
          <a className="btn btn-primary" href={href({ name: 'problem', index: problemNumber(open) })}>
            Go to the checkpoint
          </a>
        </p>
      </main>
    );
  }
  const results = (only ?? CHECKPOINT).map((id) => {
    const p = PROBLEMS.find((x) => x.id === id) as Problem;
    const e = entries[id] ?? empty;
    return { p, verdicts: CP_QUESTIONS.map((q) => ({ q, v: judgeCheckpoint(p, q.key, e[q.key]) })) };
  });
  const right = results.reduce((n, r) => n + r.verdicts.filter((x) => x.v.correct).length, 0);
  const total = results.length * CP_QUESTIONS.length;
  const Wrap = embedded ? 'section' : 'main';
  return (
    <Wrap className={embedded ? 'cp-results is-embedded' : 'page cp-results'} id={embedded ? undefined : 'main'} aria-label={embedded ? 'Your results' : undefined}>
      {embedded ? <h2>Your results</h2> : <h1>Checkpoint results</h1>}
      <p className="lede">
        <strong>
          {right} of {total}
        </strong>{' '}
        right. Here is every answer next to what Java does, with an explanation for each one that was off.
      </p>
      {results.map(({ p, verdicts }) => (
        <section className="cp-problem" key={p.id} aria-labelledby={`cpr-${p.id}`}>
          <h2 id={`cpr-${p.id}`}>
            <span className="cp-num">Problem {problemNumber(p.id)}</span> {p.title}
          </h2>
          <div className="cp-grid">
            <SnippetCode code={displayText(p)} label={`Java code for problem ${problemNumber(p.id)}`} />
            <div className="table-scroll">
              <table className="simple cp-table">
                <thead>
                  <tr>
                    <th scope="col">Question</th>
                    <th scope="col">You said</th>
                    <th scope="col">Java</th>
                  </tr>
                </thead>
                <tbody>
                  {verdicts.map(({ q, v }) => (
                    <tr key={q.key} className={v.correct ? 'is-right' : 'is-wrong'}>
                      <td>
                        <Rich text={q.short(p)} />
                      </td>
                      <td>
                        <span className="cp-given">{v.given || 'blank'}</span>
                      </td>
                      <td>
                        <span className="cp-java">
                          {v.correct ? <CheckIcon size={14} /> : null}
                          {v.expected}
                        </span>
                        <span className="sr-only">{v.correct ? ', right' : ', not right'}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {verdicts
            .filter(({ v }) => !v.correct)
            .map(({ q, v }) => (
              <div className="note cp-note is-wrong" key={q.key}>
                <Explanation misconception={v.misconception} headline={v.headline} message={v.message} brief={v.misconception !== null && brief.includes(v.misconception)} tag={<div className="note-tag">{q.key === 'count' ? 'Passes' : q.key === 'final' ? 'Where the loop ends' : 'Output'}</div>} />
              </div>
            ))}
          <details className="cp-trace">
            <summary>Show the full trace</summary>
            <div className="table-scroll">
              <StaticTrace p={p} t={simulate(p)} caption={`Trace of problem ${problemNumber(p.id)}`} />
            </div>
          </details>
        </section>
      ))}
      <div className="row-actions">
        <SettleButton onClick={onNext} autoFocus>
          {nextLabel}
        </SettleButton>
      </div>
      <DesignNote cite="Hattie and Timperley 2007">Each explanation uses the problem's real values and names the process step behind the mistake.</DesignNote>
    </Wrap>
  );
}

/** One checkpoint problem tried from the problem bank, with its results right after. */
export function CheckpointTry({ p, onBack }: { p: Problem; onBack: () => void }) {
  const [entry, setEntry] = useState<CheckpointEntry>(empty);
  const [submitted, setSubmitted] = useState(false);
  return (
    <>
      <CheckpointScreen p={p} entry={entry} submitted={submitted} onChange={setEntry} onNext={() => undefined} onSubmit={() => setSubmitted(true)} tryMode />
      {submitted && (
        <div className="page cp-try-results">
          <CheckpointResults entries={{ [p.id]: entry }} submitted brief={[]} onNext={onBack} only={[p.id]} nextLabel="Back to the problem bank" embedded />
        </div>
      )}
    </>
  );
}
