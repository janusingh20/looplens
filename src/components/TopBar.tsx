import { useRef, type ReactNode } from 'react';
import { CheckIcon } from './bits';
import { LensMark } from './Diagrams';
import { href } from '../lib/route';
import { GROUP_LABEL, STAGES, type Stage } from '../lib/stages';
import type { Condition } from '../lib/prefs';

export interface StageView {
  stage: Stage;
  state: 'done' | 'current' | 'todo';
  /** can the learner open it from the progress bar */
  open: boolean;
}

function Journey({ views, current }: { views: StageView[]; current: number }) {
  const cur = STAGES[current];
  const doneCount = views.filter((v) => v.state === 'done').length;
  return (
    <nav className="journey" aria-label="Your progress">
      <ol className="pips">
        {views.map((v, k) => {
          const first = k === 0 || STAGES[k - 1].group !== v.stage.group;
          const isProblem = v.stage.route.name === 'problem';
          const name = `${v.stage.label} (${GROUP_LABEL[v.stage.group]})${v.state === 'done' ? ', done' : v.state === 'current' ? ', you are here' : ''}`;
          const body = (
            <>
              {isProblem ? <span className="pip-n">{v.stage.pip}</span> : <span className="pip-dot" aria-hidden="true" />}
              {v.state === 'done' && !isProblem && <CheckIcon size={10} />}
            </>
          );
          return (
            <li key={v.stage.id} className={`pip is-${v.state}${first ? ' g-start' : ''}${isProblem ? '' : ' is-step'}`} title={name}>
              {v.open ? (
                <a href={href(v.stage.route)} aria-label={name} aria-current={v.state === 'current' ? 'step' : undefined}>
                  {body}
                </a>
              ) : (
                <span aria-label={name} role="img">
                  {body}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="journey-now">
        {cur ? (
          <>
            {!cur.label.toLowerCase().includes(GROUP_LABEL[cur.group].toLowerCase()) && <span className="journey-group">{GROUP_LABEL[cur.group]}</span>}
            <span className="journey-label">{cur.label}</span>
          </>
        ) : null}
        <span className="journey-meter" aria-hidden="true">
          <span style={{ width: `${(100 * doneCount) / STAGES.length}%` }} />
        </span>
      </p>
    </nav>
  );
}

/** Demo tools for the progress video and for reviewers: shown only with design notes on. */
function JumpMenu({ condition, onCondition }: { condition: Condition; onCondition: (c: Condition) => void }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const close = () => {
    if (ref.current) ref.current.open = false;
  };
  const groups = [...new Set(STAGES.map((s) => s.group))];
  return (
    <details className="jump" ref={ref}>
      <summary className="tool">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2 4h12M2 8h12M2 12h7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        <span className="tool-label">Jump to</span>
      </summary>
      <div className="jump-panel">
        <fieldset className="jump-cond">
          <legend>Condition</legend>
          {(['predict', 'watch'] as Condition[]).map((c) => (
            <label key={c} className={condition === c ? 'is-on' : ''}>
              <input type="radio" name="condition" checked={condition === c} onChange={() => onCondition(c)} />
              {c === 'predict' ? 'Predict (with feedback)' : 'Watch (step through only)'}
            </label>
          ))}
        </fieldset>
        <nav aria-label="Every stage">
          {groups.map((g) => (
            <div className="jump-group" key={g}>
              <p className="jump-head">{GROUP_LABEL[g]}</p>
              <ul>
                {STAGES.filter((s) => s.group === g).map((s) => (
                  <li key={s.id}>
                    <a href={href(s.route)} onClick={close}>
                      {s.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div className="jump-group">
            <p className="jump-head">Behind the scenes</p>
            <ul>
              <li>
                <a href={href({ name: 'bank' })} onClick={close}>
                  Problem bank, tests, and Java verification
                </a>
              </li>
              <li>
                <a href={href({ name: 'evaluation' })} onClick={close}>
                  Evaluation plan and analysis
                </a>
              </li>
              <li>
                <a href={href({ name: 'start' })} onClick={close}>
                  Start page
                </a>
              </li>
            </ul>
          </div>
        </nav>
      </div>
    </details>
  );
}

export function TopBar({
  views,
  current,
  notes,
  onNotes,
  dark,
  onTheme,
  condition,
  onCondition,
  extra,
}: {
  /** the journey's stages, when the page is part of the journey */
  views?: StageView[];
  current: number;
  notes: boolean;
  onNotes: () => void;
  dark: boolean;
  onTheme: () => void;
  condition: Condition;
  onCondition: (c: Condition) => void;
  extra?: ReactNode;
}) {
  return (
    <header className="topbar">
      <a className="wordmark" href={href({ name: 'start' })} aria-label="LoopLens, back to the start">
        <LensMark />
        <span className="wordmark-text">LoopLens</span>
      </a>
      {views && current >= 0 && <Journey views={views} current={current} />}
      <div className="topbar-tools">
        {extra}
        {notes && <JumpMenu condition={condition} onCondition={onCondition} />}
        {notes && condition === 'watch' && <span className="cond-badge">Watch condition</span>}
        <button type="button" className={`tool${notes ? ' is-on' : ''}`} aria-pressed={notes} aria-label="Design notes" onClick={onNotes} title="Show the course concept behind each feature">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2 2.5h4.5A1.5 1.5 0 0 1 8 4v9.5A1.5 1.5 0 0 0 6.5 12H2zM14 2.5H9.5A1.5 1.5 0 0 0 8 4v9.5A1.5 1.5 0 0 1 9.5 12H14z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
          </svg>
          <span className="tool-label">Design notes</span>
        </button>
        <button type="button" className="tool tool-icon" onClick={onTheme} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'} title={dark ? 'Light theme' : 'Dark theme'}>
          {dark ? (
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <circle cx="8" cy="8" r="3.2" fill="currentColor" />
              <path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6 13 13M3 13l1.4-1.4M11.6 4.4 13 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M13.5 10.2A5.8 5.8 0 0 1 5.8 2.5a5.8 5.8 0 1 0 7.7 7.7z" fill="currentColor" />
            </svg>
          )}
        </button>
      </div>
    </header>
  );
}
