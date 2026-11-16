import Prism from 'prismjs';
import 'prismjs/components/prism-java';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckIcon, DesignNote, Rich, SettleButton } from '../components/bits';
import { answerKind, CONFIDENCE, formatProblem, TESTS, type FormId, type TestItem } from '../content/tests';
import type { TestAnswer, TestRun } from '../lib/journey';

// The A3 pre and post test, one item per screen. No feedback here: this is a
// measurement, so it never says whether an answer is right. A header answer
// that can't be read as a check gets a format hint, nothing more.

export function SnippetCode({ code, label }: { code: string; label: string }) {
  const html = useMemo(() => Prism.highlight(code, Prism.languages.java, 'java'), [code]);
  return (
    <div className="code test-code" role="region" aria-label={label} tabIndex={0}>
      <pre className="code-pre">
        <code dangerouslySetInnerHTML={{ __html: html }} />
      </pre>
    </div>
  );
}

function Item({ it, saved, onSave, onSkip, onBack, last, n, total }: { it: TestItem; saved?: TestAnswer; onSave: (answer: string, confidence: number, ms: number) => void; onSkip: (ms: number) => void; onBack: (() => void) | null; last: boolean; n: number; total: number }) {
  const kind = answerKind(it);
  const [answer, setAnswer] = useState(saved?.answer ?? '');
  const [conf, setConf] = useState<number | null>(saved?.confidence ?? null);
  const [err, setErr] = useState<{ field: 'answer' | 'confidence'; text: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const confBox = useRef<HTMLFieldSetElement>(null);
  const born = useRef(performance.now());
  const errId = `t-${it.id}-err`;

  useEffect(() => {
    input.current?.focus({ preventScroll: true });
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const a = answer.trim();
    if (!a) {
      setErr({ field: 'answer', text: 'Type an answer, or choose Skip this one.' });
      input.current?.focus();
      return;
    }
    if (kind === 'number' && !/^[+-]?\d+$/.test(a)) {
      setErr({ field: 'answer', text: 'Type a whole number, like 4 or -2.' });
      input.current?.focus();
      return;
    }
    const fmt = formatProblem(it, a);
    if (fmt) {
      setErr({ field: 'answer', text: fmt });
      input.current?.focus();
      return;
    }
    if (conf === null) {
      setErr({ field: 'confidence', text: 'Choose how sure you are.' });
      confBox.current?.querySelector<HTMLInputElement>('input')?.focus();
      return;
    }
    onSave(a, conf, Math.round(performance.now() - born.current));
  };

  return (
    <form className="test-card" onSubmit={submit} noValidate aria-describedby={err ? errId : undefined}>
      <p className="test-count">
        Question {n} of {total}
      </p>
      <SnippetCode code={it.code} label={`Java code for question ${n}`} />
      <label className="test-q" htmlFor={`t-${it.id}`}>
        <Rich text={it.question} />
      </label>
      <div className="test-answer">
        {it.kind === 'header' && <span className="test-prefix">Check:</span>}
        <input
          ref={input}
          id={`t-${it.id}`}
          className={`typed-input${it.kind === 'header' ? ' is-wide' : ''}`}
          type="text"
          inputMode={kind === 'number' ? 'numeric' : 'text'}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          value={answer}
          placeholder={it.kind === 'header' ? 'i ...' : undefined}
          aria-invalid={err?.field === 'answer' ? true : undefined}
          aria-describedby={err?.field === 'answer' ? errId : undefined}
          onKeyDown={(e) => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.key.length === 1 && kind === 'number' && !/[0-9+-]/.test(e.key)) e.preventDefault();
          }}
          onChange={(e) => {
            setAnswer(e.target.value);
            if (err?.field === 'answer') setErr(null);
          }}
        />
      </div>
      {it.kind === 'output' && <p className="hint">Type exactly what it prints. Spaces between numbers are fine.</p>}
      <fieldset className="conf" ref={confBox} aria-invalid={err?.field === 'confidence' ? true : undefined} aria-describedby={err?.field === 'confidence' ? errId : undefined}>
        <legend>How sure are you?</legend>
        <div className="conf-options">
          {CONFIDENCE.map((c) => (
            <label key={c.value} className={`conf-opt${conf === c.value ? ' is-on' : ''}`}>
              <input
                type="radio"
                name={`conf-${it.id}`}
                value={c.value}
                checked={conf === c.value}
                onChange={() => {
                  setConf(c.value);
                  if (err?.field === 'confidence') setErr(null);
                }}
              />
              <span className="conf-n">{c.value}</span>
              <span className="conf-label">{c.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {err && (
        <p id={errId} className="field-err" role="alert">
          <Rich text={err.text} />
        </p>
      )}
      <div className="row-actions test-actions">
        <button type="submit" className="btn btn-primary">
          {last ? 'Finish the test' : 'Next question'}
        </button>
        <button type="button" className="btn-quiet" onClick={() => onSkip(Math.round(performance.now() - born.current))}>
          Skip this one
        </button>
        {onBack && (
          <button type="button" className="btn-quiet test-back" onClick={onBack}>
            Back
          </button>
        )}
      </div>
    </form>
  );
}

export function TestScreen({
  which,
  form,
  run,
  onSave,
  onSkip,
  onBack,
  onNext,
}: {
  which: 'pre' | 'post';
  form: FormId;
  run: TestRun;
  onSave: (it: TestItem, answer: string, confidence: number, ms: number) => void;
  onSkip: (it: TestItem, ms: number) => void;
  onBack: () => void;
  /** after the test is finished */
  onNext: () => void;
}) {
  const items = TESTS[form];
  const pre = which === 'pre';
  const title = pre ? 'Pre test' : 'Post test';
  if (run.submitted || run.cur >= items.length) {
    const answered = items.filter((it) => run.answers[it.id]?.answer).length;
    return (
      <main className="page test" id="main">
        <h1>
          <CheckIcon size={26} /> {pre ? 'Pre test done' : 'Post test done'}
        </h1>
        <p className="lede">
          {pre
            ? `Thanks. You answered ${answered} of ${items.length}. You'll see how you did at the very end, next to the post test. Next, a short warm up on how a for loop runs.`
            : `Thanks. You answered ${answered} of ${items.length}. One last step: your own rule for counting a loop's passes.`}
        </p>
        <div className="row-actions">
          <SettleButton onClick={onNext} autoFocus>
            {pre ? 'Start the warm up' : 'Write your rule'}
          </SettleButton>
        </div>
      </main>
    );
  }
  const it = items[run.cur];
  return (
    <main className="page test" id="main">
      <h1>{title}</h1>
      <p className="lede">
        {pre
          ? 'Ten short questions before you start. Answer from the code alone, without running it. There is no penalty for being wrong, and your answers are saved without your name.'
          : 'The same kind of ten questions, with different numbers, now that you have practiced. Answer from the code alone.'}
      </p>
      <div className="progress-line test-progress">
        <span className="meter" aria-hidden="true">
          <span style={{ width: `${(100 * run.cur) / items.length}%` }} />
        </span>
      </div>
      <Item key={it.id} it={it} saved={run.answers[it.id]} n={run.cur + 1} total={items.length} last={run.cur === items.length - 1} onSave={(a, c, ms) => onSave(it, a, c, ms)} onSkip={(ms) => onSkip(it, ms)} onBack={run.cur > 0 ? onBack : null} />
      <DesignNote cite="Proposal, section 5 (A3); Campbell and Stanley 1963">
        Two parallel forms in random order: half the learners take Form A first, half take Form B first, so a difference between forms can't pass for learning. This learner has Form {form} {pre ? 'now' : 'now, after practice'}.
      </DesignNote>
      <DesignNote cite="Biggs 1996">Every item maps to an objective the practice targets (LO1 to LO5): the test, the practice, and the objectives are aligned.</DesignNote>
      <DesignNote cite="Proposal, RQ3">The confidence rating separates a confident misconception (3 or 4) from a guess (1 or 2). No feedback appears during a test.</DesignNote>
    </main>
  );
}
