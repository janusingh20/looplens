import { useEffect, useRef, useState } from 'react';
import { DesignNote, Rich, SettleButton } from '../components/bits';

// After the post test: the learner writes their own rule for counting a
// loop's passes, then compares it with one way to say it. The written rule
// is evidence too: it shows whether the counting rule (M1) generalized.

export const EXPERT_RULE =
  'List the values the loop variable takes while the check is true: start at the first value, apply the update, and stop at the first value that makes the check false. The number of values in that list is the number of passes. The bound alone tells you when to stop, not how many passes there are, and if the first check is false, the answer is zero.';

export function RuleScreen({ text, stage, onSave, onFinish }: { text: string; stage: 'write' | 'review' | 'done'; onSave: (text: string) => void; onFinish: () => void }) {
  const [draft, setDraft] = useState(text);
  const [err, setErr] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (stage === 'write') ref.current?.focus({ preventScroll: true });
  }, [stage]);

  return (
    <main className="page rule" id="main">
      <h1>Your rule for counting passes</h1>
      {stage === 'write' ? (
        <form
          className="selfx"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.trim()) {
              setErr('Write a sentence or two first, or choose Skip.');
              ref.current?.focus();
              return;
            }
            onSave(draft.trim());
          }}
        >
          <label htmlFor="rule-text" className="selfx-label">
            In your own words, how do you figure out how many times a for loop's body runs? Write it so a classmate could use it on their next assignment.
          </label>
          <textarea
            id="rule-text"
            ref={ref}
            rows={4}
            value={draft}
            aria-invalid={err ? true : undefined}
            aria-describedby={err ? 'rule-err' : undefined}
            onChange={(e) => {
              setDraft(e.target.value);
              setErr('');
            }}
            placeholder="To count the passes, I..."
          />
          {err && (
            <p id="rule-err" className="field-err" role="alert">
              {err}
            </p>
          )}
          <div className="row-actions">
            <button type="submit" className="btn btn-primary">
              Save and compare
            </button>
            <button type="button" className="btn-quiet" onClick={() => onSave('')}>
              Skip
            </button>
          </div>
          <DesignNote cite="Chi 1989; proposal, after the post test">The learner states the counting rule in their own words, so it can be compared with the one the problems practiced.</DesignNote>
        </form>
      ) : (
        <div className="review">
          {text ? (
            <>
              <p className="review-label">You wrote</p>
              <blockquote className="review-mine">{text}</blockquote>
            </>
          ) : null}
          <p className="review-label">One way to say it</p>
          <blockquote className="review-expert">
            <Rich text={EXPERT_RULE} />
          </blockquote>
          <p className="hint">Did yours say where to start, how to step, and when to stop? Those three decide the count.</p>
          <div className="row-actions">
            <SettleButton onClick={onFinish} autoFocus>
              See your summary
            </SettleButton>
          </div>
        </div>
      )}
    </main>
  );
}
