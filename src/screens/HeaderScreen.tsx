import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckIcon, DesignNote, Rich, SettleButton } from '../components/bits';
import { CodePanel, Console } from '../components/CodePanel';
import { Explanation } from '../components/Feedback';
import { StaticTrace } from '../components/Ledger';
import { announce } from '../lib/announce';
import type { HeaderState } from '../lib/journey';
import { judgeHeader, otherChecks, parseCheck, type HeaderTarget, type HeaderVerdict } from '../sim/header';
import { simulate } from '../sim/simulate';
import type { MisconceptionId, Problem } from '../sim/types';

// Header problems (LO5, transfer): the learner writes the check, LoopLens
// runs the loop it makes and shows its trace. Any check that gives exactly
// the target values is right. After two misses, a working check can be shown.

const plain = (x: string) => x.replace(/`/g, '');

export function headerTarget(p: Problem): HeaderTarget {
  return { v: p.v, start: p.start, update: p.update, values: p.header?.values ?? [] };
}

/** The verdict for a check the learner typed (null when it can't be read). */
export function verdictFor(p: Problem, text: string): HeaderVerdict | null {
  const c = parseCheck(text, p.v);
  return 'error' in c ? null : judgeHeader(headerTarget(p), c);
}

function TracePanel({ p, v }: { p: Problem; v: HeaderVerdict | null }) {
  const trace = useMemo(() => {
    if (!v || v.run.infinite) return null;
    const c = parseCheck(v.check, p.v);
    if ('error' in c) return null;
    const q: Problem = { ...p, op: c.op, bound: c.bound };
    try {
      return { q, t: simulate(q) };
    } catch {
      return null;
    }
  }, [p, v]);
  if (!v)
    return (
      <div className="header-empty">
        <p>Run your check to see the trace of the loop it makes, step by step.</p>
      </div>
    );
  if (v.run.infinite)
    return (
      <div className="header-empty">
        <p>
          This loop never stops: the body runs with <code className="ic">{p.v}</code> = {v.run.values.slice(0, 8).join(', ')}, and so on. LoopLens stopped it after {v.run.values.length} passes.
        </p>
      </div>
    );
  if (!trace) return null;
  return (
    <div className="table-scroll">
      <StaticTrace p={trace.q} t={trace.t} caption={`Trace of the loop with the check ${v.check}`} />
    </div>
  );
}

export function HeaderScreen({
  p,
  state,
  brief,
  onAttempt,
  onReveal,
  onNext,
  nextLabel,
  onRestart,
}: {
  p: Problem;
  state: HeaderState | undefined;
  /** misconceptions this learner has already met (their feedback starts short) */
  brief: MisconceptionId[];
  onAttempt: (text: string, v: HeaderVerdict) => void;
  onReveal: () => void;
  onNext: () => void;
  nextLabel: string;
  onRestart: () => void;
}) {
  const attempts = state?.attempts ?? [];
  const lastText = attempts.length ? attempts[attempts.length - 1].text : '';
  const [text, setText] = useState(lastText);
  const [err, setErr] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const last = useMemo(() => (lastText ? verdictFor(p, lastText) : null), [p, lastText]);
  const solved = Boolean(last?.correct);
  const shown = Boolean(state?.done && !solved);
  const misses = attempts.filter((a) => !a.correct).length;
  // a misconception met on an earlier try of this same problem also starts short
  const metHere = attempts.slice(0, -1).map((a) => verdictFor(p, a.text)?.misconception ?? null);
  const target = headerTarget(p);
  const reference = `${p.v} ${p.op} ${p.bound}`;

  useEffect(() => {
    if (!solved && !shown) input.current?.focus({ preventScroll: true });
  }, [solved, shown]);

  const run = (e: React.FormEvent) => {
    e.preventDefault();
    const c = parseCheck(text, p.v);
    if ('error' in c) {
      setErr(c.error);
      announce(plain(c.error));
      input.current?.focus();
      return;
    }
    setErr('');
    const v = judgeHeader(target, c);
    onAttempt(c.text, v);
    setText(c.text);
    announce(plain(v.correct ? v.message : v.headline));
  };

  const field = (
    <input
      ref={input}
      className="slot-input"
      type="text"
      value={text}
      size={Math.max(9, text.length + 1)}
      readOnly={solved || shown}
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
      spellCheck={false}
      aria-label={`The check, between the two semicolons. ${plain(p.header?.prompt ?? '')}`}
      aria-invalid={err ? true : undefined}
      aria-describedby={err ? 'header-err' : undefined}
      placeholder={`${p.v} ...`}
      form="header-form"
      onChange={(e) => {
        setText(e.target.value);
        setErr('');
      }}
    />
  );

  const output = last ? (last.run.infinite ? `${last.run.values.join(' ')} ...` : last.run.values.join(' ')) : shown ? target.values.join(' ') : '';

  return (
    <main className="workspace" id="main">
      <div className="col-left">
        <header className="prob-head">
          <h1>{p.title}</h1>
          <p className="prob-task">Now you write the loop. Fill in the check so the body runs with exactly the values below and then stops. LoopLens runs your loop and shows its trace.</p>
          <DesignNote cite="Proposal LO5; Renkl 2003">Transfer: after tracing loops, the learner writes one. Any check that gives exactly the target values is accepted.</DesignNote>
        </header>

        <section className="panel panel-code" aria-label="Code and output">
          <CodePanel problem={p} activeLine={null} activeSegment={null} activePhase={null} slot={{ role: 'cond', node: shown ? <span className="slot-shown">{reference}</span> : field }} label="Java code with a blank for the check" />
          <Console text={output ? `${output}` : ''} placeholder="Run your check to see what it prints" />
        </section>

        <section className="task" aria-label="Your task">
          <div className="target">
            <p className="target-head">The body should run with</p>
            <p className="target-values">
              {target.values.map((x, k) => (
                <span key={k} className="chip">
                  {p.v} = {x}
                </span>
              ))}
              <span className="target-then">then stop</span>
            </p>
          </div>

          {!solved && !shown && (
            <form id="header-form" className="header-form" onSubmit={run} noValidate>
              <div className="row-actions">
                <button type="submit" className="btn btn-primary">
                  Run my check
                </button>
                <span className="hint">
                  Type the check in the code, like <code className="ic">{p.v} &lt; 20</code>, then press Enter
                </span>
              </div>
              {err && (
                <p id="header-err" className="field-err" role="alert">
                  <Rich text={err} />
                </p>
              )}
            </form>
          )}

          {last && !last.correct && !shown && (
            <div className="note header-note is-wrong" key={attempts.length}>
              <Explanation misconception={last.misconception} headline={last.headline} message={last.message} brief={last.misconception !== null && (brief.includes(last.misconception) || metHere.includes(last.misconception))} tag={<div className="note-tag">Your check, run</div>} />
              <p className="hint">Change the check in the code and run it again.</p>
              {misses >= 2 && (
                <button type="button" className="btn-quiet" onClick={onReveal}>
                  Show me a check that works
                </button>
              )}
            </div>
          )}

          {(solved || shown) && (
            <div className="done-box" key="done">
              <h2 className="done-title">
                <CheckIcon size={22} />
                {solved ? 'Your check works' : 'A check that works'}
              </h2>
              {solved && last ? (
                <p>
                  <Rich text={last.message} />
                </p>
              ) : (
                <p>
                  <Rich text={judgeHeader(target, parseCheck(reference, p.v) as Exclude<ReturnType<typeof parseCheck>, { error: string }>).message.replace(/^Right\. /, '')} />
                </p>
              )}
              {otherChecks(target, solved && last ? last.check : reference).length > 0 && (
                <p className="others">
                  {solved ? 'Other checks that also work:' : 'These work too:'}{' '}
                  {otherChecks(target, solved && last ? last.check : reference).map((c, k, all) => (
                    <span key={c}>
                      <code className="ic">{c}</code>
                      {k < all.length - 1 ? ', ' : '.'}
                    </span>
                  ))}
                </p>
              )}
              <div className="row-actions">
                <SettleButton onClick={onNext} autoFocus>
                  {nextLabel}
                </SettleButton>
              </div>
            </div>
          )}
          <button type="button" className="btn-quiet restart" onClick={onRestart}>
            Restart this problem
          </button>
        </section>
      </div>

      <div className="panel panel-trace">
        <div className="panel-notes">
          <DesignNote cite="Hattie and Timperley 2007">Feedback describes what the learner's loop actually does (process level), not just right or wrong.</DesignNote>
        </div>
        <TracePanel p={p} v={shown ? verdictFor(p, reference) : last} />
      </div>
    </main>
  );
}
