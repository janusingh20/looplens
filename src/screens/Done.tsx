import { useState } from 'react';
import { CheckIcon, DesignNote, Rich } from '../components/bits';
import { MISCONCEPTION_ORDER, MISCONCEPTIONS } from '../content/feedback';
import type { TestScore } from '../content/tests';
import type { Condition } from '../lib/prefs';
import type { MisconceptionId } from '../sim/types';
import { href } from '../lib/route';

// The end of the journey: the boundary rules as a checklist to keep, with the
// ones this learner ran into marked and listed first, the pre and post test
// side by side, and the learner's own counting rule.

export interface DoneRow {
  n: number;
  title: string;
  kind: string;
  status: string;
  done: boolean;
  href: string;
}

const plain = (x: string) => x.replace(/`/g, '');

export function checklistText(hits: Map<MisconceptionId, number>, order: MisconceptionId[], rule: string): string {
  const lines = ['LoopLens: boundary rules checklist', ''];
  order.forEach((id, k) => {
    const m = MISCONCEPTIONS[id];
    const n = hits.get(id) ?? 0;
    lines.push(`${k + 1}. ${m.name}${n ? ` (came up ${n === 1 ? 'once' : `${n} times`})` : ''}: ${plain(m.rule)}`);
  });
  if (rule) lines.push('', `My rule for counting passes: ${rule}`);
  return lines.join('\n');
}

export function Done({
  condition,
  finished,
  pre,
  post,
  hits,
  ruleText,
  rows,
  stepsAsked,
  stepsRight,
  next,
  onRestartAll,
}: {
  condition: Condition;
  finished: boolean;
  pre: TestScore | null;
  post: TestScore | null;
  hits: Map<MisconceptionId, number>;
  ruleText: string;
  rows: DoneRow[];
  stepsAsked: number;
  stepsRight: number;
  next: { href: string; label: string } | null;
  onRestartAll: () => void;
}) {
  const watch = condition === 'watch';
  const order = [...MISCONCEPTION_ORDER].sort((a, b) => (hits.get(b) ?? 0) - (hits.get(a) ?? 0) || MISCONCEPTION_ORDER.indexOf(a) - MISCONCEPTION_ORDER.indexOf(b));
  const [copied, setCopied] = useState<'' | 'ok' | 'select'>('');
  const text = checklistText(hits, order, ruleText);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied('ok');
    } catch {
      setCopied('select');
    }
  };
  const [confirming, setConfirming] = useState(false);

  return (
    <main className="page done" id="main">
      <h1>{finished ? 'Your boundary rules checklist' : 'Your progress so far'}</h1>
      <p className="lede">
        {finished
          ? 'You finished LoopLens. Keep these five rules for your next coding assignment. The ones you ran into are marked and listed first.'
          : 'These are the five rules LoopLens practices. The ones you have run into so far are marked and listed first.'}
      </p>

      {(pre || post) && (
        <section className="prepost" aria-labelledby="pp">
          <h2 id="pp" className="sr-only">
            Pre test and post test
          </h2>
          <div className="pp-cell">
            <span className="pp-label">Pre test</span>
            <span className="pp-score">{pre ? `${pre.right} of ${pre.total}` : 'Not taken'}</span>
          </div>
          <div className="pp-arrow" aria-hidden="true">
            <svg width="28" height="14" viewBox="0 0 28 14">
              <path d="M1 7h24M19 1.5 25.5 7 19 12.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div className="pp-cell">
            <span className="pp-label">Post test</span>
            <span className="pp-score">{post ? `${post.right} of ${post.total}` : 'Not yet'}</span>
          </div>
          {pre && post && (
            <p className="pp-note">
              {post.right > pre.right
                ? `${post.right - pre.right} more right after practice.`
                : post.right === pre.right
                  ? 'The same score both times.'
                  : 'A lower score after practice. The checklist below points to where to look.'}
            </p>
          )}
        </section>
      )}
      {watch && finished && (
        <p className="recap">
          You used the step through version. <a href="?condition=predict#problem-1">Try the full version</a>, with predictions and feedback on every step.
        </p>
      )}
      {!watch && stepsAsked > 0 && (
        <p className="recap">
          You made <strong>{stepsAsked}</strong> step {stepsAsked === 1 ? 'prediction' : 'predictions'} in practice and got <strong>{stepsRight}</strong> right on the first try.
        </p>
      )}

      <ol className="rules">
        {order.map((id) => {
          const n = hits.get(id) ?? 0;
          const m = MISCONCEPTIONS[id];
          return (
            <li key={id} className={n ? 'is-hit' : ''}>
              <div className="rules-head">
                <span className="mc-id">{id}</span>
                <span className="rules-name">{m.name}</span>
                {n > 0 && <span className="rules-count">came up {n === 1 ? 'once' : `${n} times`}</span>}
              </div>
              <p>
                <Rich text={m.rule} />
              </p>
            </li>
          );
        })}
      </ol>
      <DesignNote cite="Proposal, after practice">The rules summary to keep, framed as a checklist for the learner's next coding assignment, with the misconceptions they hit most first.</DesignNote>

      {ruleText && (
        <section className="my-rule" aria-labelledby="my-rule">
          <h2 id="my-rule">Your rule for counting passes</h2>
          <blockquote className="review-mine">{ruleText}</blockquote>
        </section>
      )}

      <div className="row-actions done-actions">
        <button type="button" className="btn btn-primary" onClick={copy}>
          {copied === 'ok' ? (
            <>
              <CheckIcon size={16} /> Copied
            </>
          ) : (
            'Copy the checklist'
          )}
        </button>
        <button type="button" className="btn" onClick={() => window.print()}>
          Print
        </button>
        {next && (
          <a className="btn" href={next.href}>
            {next.label}
          </a>
        )}
      </div>
      {copied === 'select' && (
        <div className="copy-fallback">
          <label htmlFor="checklist-text">Your browser blocked copying. Select the text and copy it yourself:</label>
          <textarea id="checklist-text" readOnly rows={8} value={text} onFocus={(e) => e.currentTarget.select()} />
        </div>
      )}

      <section className="done-problems" aria-labelledby="done-p">
        <h2 id="done-p">Your problems</h2>
        <div className="table-scroll">
          <table className="simple">
            <thead>
              <tr>
                <th scope="col">Problem</th>
                <th scope="col">Kind</th>
                <th scope="col">{watch ? 'Status' : 'Result'}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.n}>
                  <td>
                    <a href={r.href}>
                      {r.n}. {r.title}
                    </a>
                  </td>
                  <td>{r.kind}</td>
                  <td>
                    {r.done ? (
                      <span className="status-done">
                        <CheckIcon size={14} />
                        {r.status}
                      </span>
                    ) : (
                      <span className="status-open">{r.status}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {confirming ? (
        <div className="confirm" role="group" aria-labelledby="confirm-q">
          <p id="confirm-q">Clear your answers in this browser and start over from the pre test?</p>
          <div className="row-actions">
            <button type="button" className="btn btn-danger" onClick={onRestartAll}>
              Clear and start over
            </button>
            <button type="button" className="btn-quiet" onClick={() => setConfirming(false)} autoFocus>
              Keep my answers
            </button>
          </div>
        </div>
      ) : (
        <div className="row-actions">
          <button type="button" className="btn-quiet" onClick={() => setConfirming(true)}>
            Start over from the beginning
          </button>
          <a className="btn-quiet" href={href({ name: 'bank' })}>
            See the problem bank
          </a>
        </div>
      )}
    </main>
  );
}
