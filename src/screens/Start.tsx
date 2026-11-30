import { useState } from 'react';
import { DesignNote } from '../components/bits';
import { Anatomy } from '../components/Diagrams';
import { PROBLEMS } from '../content/problems';
import { remoteLogging } from '../lib/log';
import { href } from '../lib/route';
import { VERSION } from '../version';

export function Start({ resume, onStartOver }: { resume: { href: string; label: string } | null; onStartOver: () => void }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <main className="start" id="main">
      <Anatomy />
      <div className="start-copy">
        <h1 className="display">Predict every step of a Java for loop.</h1>
        <p className="lede">
          LoopLens shows you a short loop and asks you to call each step before Java runs it. When a prediction is off, you see exactly which step went wrong and why.
        </p>
        <div className="start-actions">
          {resume ? (
            <>
              <a className="btn btn-primary btn-lg" href={resume.href}>
                Continue: {resume.label}
              </a>
              {confirming ? (
                <span className="start-confirm" role="group" aria-label="Start over?">
                  <button type="button" className="btn btn-danger" onClick={onStartOver}>
                    Clear my answers
                  </button>
                  <button type="button" className="btn-quiet" onClick={() => setConfirming(false)}>
                    Keep them
                  </button>
                </span>
              ) : (
                <button type="button" className="btn-quiet" onClick={() => setConfirming(true)}>
                  Start over
                </button>
              )}
            </>
          ) : (
            <>
              <a className="btn btn-primary btn-lg" href={href({ name: 'pretest' })}>
                Start
              </a>
              <p className="start-time">About 40 minutes</p>
            </>
          )}
        </div>
        <ul className="facts">
          <li>A short test, a warm up, then {PROBLEMS.length} problems: worked out at first, then on your own, then a checkpoint. A second short test at the end shows what changed.</li>
          <li>Stop after any problem and pick up later in this browser. Nothing to install, no account.</li>
          <li>{remoteLogging() ? 'Your answers are recorded without your name, to improve the lesson.' : 'Your answers stay in this browser and are saved without your name.'}</li>
        </ul>
        <p className="start-more">
          <a className="link-quiet" href={href({ name: 'bank' })}>
            Problem bank, tests, and Java verification
          </a>
        </p>
        <p className="start-more">
          <a className="link-quiet" href={href({ name: 'evaluation' })}>
            Evaluation plan and analysis
          </a>
        </p>
        <p className="start-version">Version {VERSION}, frozen for evaluation</p>
        <DesignNote cite="Proposal constraints C1, C2, C5">Short sessions that can stop and resume, no install or account, and anonymous answers.</DesignNote>
      </div>
    </main>
  );
}
