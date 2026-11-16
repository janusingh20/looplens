import { useRef, useState, type ReactNode } from 'react';
import { MISCONCEPTIONS } from '../content/feedback';
import type { MisconceptionId } from '../sim/types';
import { revealNearest, Rich } from './bits';

// Feedback after Milestone 1: the first time a learner meets a misconception,
// the whole explanation shows. After that, a one line version and the rule,
// with the whole explanation one click away. Shute (2008): elaborated
// feedback, delivered in manageable units.

export function MisconceptionTag({ id }: { id: MisconceptionId }) {
  const m = MISCONCEPTIONS[id];
  return (
    <div className="note-tag">
      <span className="mc-id">{m.id}</span>
      <span>{m.name}</span>
    </div>
  );
}

export function Explanation({
  misconception,
  headline,
  message,
  brief,
  tag,
}: {
  misconception: MisconceptionId | null;
  headline: string;
  message: string;
  /** start with the one line version (the learner has met this misconception before) */
  brief: boolean;
  /** shown instead of the misconception tag when there is no misconception */
  tag?: ReactNode;
}) {
  const short = Boolean(headline) && headline !== message;
  const [open, setOpen] = useState(!(brief && short));
  const m = misconception ? MISCONCEPTIONS[misconception] : null;
  const toggle = useRef<HTMLButtonElement>(null);
  return (
    <>
      {m ? <MisconceptionTag id={m.id} /> : tag}
      <p className="note-msg">
        <Rich text={open || !short ? message : headline} />
      </p>
      {m && (
        <p className="note-rule">
          <span className="rule-label">Rule</span> <Rich text={m.rule} />
        </p>
      )}
      {brief && short && (
        <button
          ref={toggle}
          type="button"
          className="btn-more"
          aria-expanded={open}
          onClick={() => {
            setOpen((x) => !x);
            // keep the rest of the note (and its Continue button) in view once it grows
            requestAnimationFrame(() => revealNearest(toggle.current?.closest('.note') ?? null));
          }}
        >
          {open ? 'Show less' : 'Show the full explanation'}
        </button>
      )}
    </>
  );
}
