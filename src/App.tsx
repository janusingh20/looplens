import { useCallback, useEffect, useRef, useState } from 'react';
import { NotesContext } from './components/bits';
import { TopBar, type StageView } from './components/TopBar';
import { PROBLEMS, byId, problemNumber } from './content/problems';
import { TESTS, scoreForm, scoreItem, type TestItem } from './content/tests';
import { announce, ANNOUNCER_ID } from './lib/announce';
import { entryComplete, formFor, loadJourney, newJourney, saveJourney, type CheckpointEntry, type HeaderState, type Journey } from './lib/journey';
import { log, newParticipantId } from './lib/log';
import { loadSessions, saveSessions } from './lib/persist';
import { applyTheme, storedTheme, systemTheme, urlCondition, urlNotes, urlStudy, type Condition, type Theme } from './lib/prefs';
import { go, href, skipToMain, useRoute, type Route } from './lib/route';
import { STAGES, frontier, stageIndex } from './lib/stages';
import { Bank } from './screens/Bank';
import { Evaluation } from './screens/Evaluation';
import { CHECKPOINT, CheckpointResults, CheckpointScreen, CheckpointTry, CP_QUESTIONS, judgeCheckpoint } from './screens/CheckpointScreen';
import { Done, type DoneRow } from './screens/Done';
import { HeaderScreen, verdictFor } from './screens/HeaderScreen';
import { MODE_LABEL, ProblemScreen } from './screens/ProblemScreen';
import { Orientation } from './screens/Orientation';
import { RuleScreen } from './screens/RuleScreen';
import { Start } from './screens/Start';
import { TestScreen } from './screens/TestScreen';
import { countVerdict, initSession, modeFor, score, sessionReducer, type SessionAction, type SessionState } from './sim/session';
import type { HeaderVerdict } from './sim/header';
import { simulate } from './sim/simulate';
import type { MisconceptionId, Mode, Problem, Trace } from './sim/types';

const traces = new Map<string, Trace>();
const traceOf = (p: Problem) => {
  let t = traces.get(p.id);
  if (!t) traces.set(p.id, (t = simulate(p)));
  return t;
};

// The journey and the problem bank's "Try it" keep separate attempts.
type Track = 'main' | 'try';
const keyOf = (p: Problem, mode: Mode, track: Track = 'main') => `${track === 'try' ? 'try:' : ''}${p.id}:${mode}`;

const KIND_LABEL: Record<string, string> = { header: 'Write the header', checkpoint: 'Checkpoint' };

/** What the page is, for the browser tab and for screen readers. */
function titleFor(route: Route): string {
  switch (route.name) {
    case 'start':
      return 'LoopLens';
    case 'problem': {
      const p = PROBLEMS[route.index - 1];
      return p ? `Problem ${route.index} of ${PROBLEMS.length}: ${p.title} | LoopLens` : 'Page not found | LoopLens';
    }
    case 'try': {
      const p = byId(route.id);
      return p ? `${p.title} | LoopLens` : 'Page not found | LoopLens';
    }
    case 'bank':
      return 'Problem bank | LoopLens';
    case 'evaluation':
      return 'Evaluation plan | LoopLens';
    default: {
      const k = stageIndex(route);
      return k >= 0 ? `${STAGES[k].label} | LoopLens` : 'LoopLens';
    }
  }
}

const routeKey = (r: Route) => (r.name === 'problem' ? `problem-${r.index}` : r.name === 'try' ? `try-${r.id}` : r.name);

/** Misconceptions a learner met in one attempt: wrong step predictions and the pass count. */
function metIn(s: SessionState | undefined): MisconceptionId[] {
  if (!s) return [];
  const out = new Set<MisconceptionId>();
  for (const rec of s.records) if (rec?.verdict && !rec.verdict.correct && rec.verdict.misconception) out.add(rec.verdict.misconception);
  const cv = countVerdict(s);
  if (cv && !cv.correct && cv.misconception && s.stage === 'done') out.add(cv.misconception);
  return [...out];
}

export function App() {
  const route = useRoute();
  const [condition, setCondition] = useState<Condition>(urlCondition);
  const [notes, setNotes] = useState(urlNotes);
  const [theme, setTheme] = useState<Theme>(() => storedTheme() ?? systemTheme());
  const sessionsRef = useRef<Record<string, SessionState>>(loadSessions());
  const [sessions, setSessions] = useState<Record<string, SessionState>>(sessionsRef.current);
  const journeyRef = useRef<Journey>(loadJourney() ?? newJourney());
  const [journey, setJourneyState] = useState<Journey>(journeyRef.current);
  // bumping a problem's counter remounts it, so a restart clears typed text too
  const [restarts, setRestarts] = useState<Record<string, number>>({});
  const [tryHeaders, setTryHeaders] = useState<Record<string, HeaderState>>({});

  const commit = (next: Record<string, SessionState>) => {
    sessionsRef.current = next;
    setSessions(next);
    saveSessions(next);
  };
  const setJourney = (f: (j: Journey) => Journey): Journey => {
    const next = f(journeyRef.current);
    journeyRef.current = next;
    setJourneyState(next);
    saveJourney(next);
    return next;
  };
  const touch = (j: Journey): Journey => (j.startedAt ? j : { ...j, startedAt: new Date().toISOString() });

  useEffect(() => {
    saveJourney(journeyRef.current); // keeps the random form order for this learner
    log('session_start', { condition, screen: route.name, order: journeyRef.current.order, study: urlStudy() });
  }, []); // once per page load

  // Each route gets its own tab title. After a route change, screen reader
  // users hear where they are: the page heading takes focus, or, on screens
  // whose first field takes focus, the screen is announced.
  const first = useRef(true);
  const rk = routeKey(route);
  useEffect(() => {
    document.title = titleFor(route);
    log('stage', { stage: rk, condition });
    if (first.current) {
      first.current = false;
      return;
    }
    if (route.name === 'problem' || route.name === 'try') {
      const p = route.name === 'problem' ? PROBLEMS[route.index - 1] : byId(route.id);
      if (p) {
        const where = route.name === 'problem' ? `Problem ${route.index} of ${PROBLEMS.length}. ` : '';
        const kind = p.role === 'checkpoint' ? 'Checkpoint' : p.role === 'header' && condition === 'predict' ? 'Write the header' : MODE_LABEL[modeFor(p, condition)];
        announce(`${where}${kind}: ${p.title}.`, true);
        return;
      }
    }
    if (route.name === 'pretest' || route.name === 'posttest') {
      const run = route.name === 'pretest' ? journeyRef.current.pre : journeyRef.current.post;
      if (!run.submitted) {
        announce(`${route.name === 'pretest' ? 'Pre test' : 'Post test'}. Question ${run.cur + 1} of 10.`, true);
        return;
      }
    }
    if (route.name === 'rule' && journeyRef.current.rule.stage === 'write') {
      announce('Your rule for counting passes.', true);
      return;
    }
    const h = document.querySelector<HTMLElement>('#main h1');
    if (h) {
      h.setAttribute('tabindex', '-1');
      h.focus({ preventScroll: true });
    }
  }, [rk]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    setTheme(next);
  };

  const switchCondition = (c: Condition) => {
    setCondition(c);
    log('condition_switch', { condition: c });
  };

  // ---------------------------------------------------------------------------
  // Problem attempts

  const act = useCallback((p: Problem, mode: Mode, track: Track, a: SessionAction) => {
    const t = traceOf(p);
    const key = keyOf(p, mode, track);
    const cur = sessionsRef.current[key] ?? initSession(p, mode, t);
    const next = sessionReducer(p, t, cur, a);
    if (next === cur) return;
    // log what changed: one event per prediction, one per finished problem
    if (a.type === 'answer') {
      const slot = cur.slots[cur.cur];
      const v = next.records[cur.cur]?.verdict;
      const row = slot.kind === 'count' ? null : t.rows[slot.row];
      log('prediction', {
        problem: p.id,
        mode,
        track,
        slot: slot.kind,
        step: row?.step ?? null,
        phase: row?.phase ?? null,
        answer: v?.given ?? null,
        expected: v?.expected ?? null,
        correct: v?.correct ?? null,
        misconception: v?.misconception ?? null,
        variant: v?.variant ?? null,
        ms: a.ms,
      });
    }
    if (a.type === 'selfExplain') log('self_explanation', { problem: p.id, text: a.text });
    if (cur.stage !== 'done' && next.stage === 'done') {
      const sc = score(next);
      const cv = countVerdict(next);
      log('problem_done', { problem: p.id, mode, track, asked: sc.asked, right: sc.right, misconceptions: sc.misconceptions.map((m) => m.id).join(' '), countRight: cv ? cv.correct : null });
    }
    if (track === 'main' && !journeyRef.current.startedAt) setJourney(touch);
    commit({ ...sessionsRef.current, [key]: next });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const restart = useCallback((p: Problem, mode: Mode, track: Track) => {
    const key = keyOf(p, mode, track);
    const { [key]: _gone, ...rest } = sessionsRef.current;
    commit(rest);
    setRestarts((r) => ({ ...r, [key]: (r[key] ?? 0) + 1 }));
    log('problem_restart', { problem: p.id, mode, track });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const restartAll = () => {
    commit({});
    setJourney(() => newJourney());
    setTryHeaders({});
    setRestarts((r) => {
      const bumped = Object.fromEntries(Object.entries(r).map(([k, n]) => [k, n + 1]));
      return { ...bumped, journey: (r.journey ?? 0) + 1 };
    });
    log('restart_all', {});
    newParticipantId(); // a fresh journey is a new anonymous participant
    go({ name: 'start' });
  };

  // ---------------------------------------------------------------------------
  // Tests, header problems, checkpoint, rule

  const saveItem = (which: 'pre' | 'post', it: TestItem, answer: string | null, confidence: number | null, ms: number) => {
    const sc = scoreItem(it, answer);
    log('test_answer', { phase: which, form: it.form, problem: it.id, slot: it.kind, answer: answer === null ? null : sc.scored, expected: it.answer, correct: sc.correct, misconception: sc.misconception, confidence, skipped: answer === null, ms });
    const before = journeyRef.current[which].submitted;
    const next = setJourney((j) => {
      const run = j[which];
      const items = TESTS[formFor(j, which)];
      const cur = Math.min(run.cur + 1, items.length);
      return touch({ ...j, [which]: { cur, answers: { ...run.answers, [it.id]: { answer, confidence, ms } }, submitted: cur >= items.length } });
    });
    if (!before && next[which].submitted) {
      const form = formFor(next, which);
      const s = scoreForm(form, next[which].answers);
      log('test_submit', { phase: which, form, right: s.right, total: s.total, byObjective: s.byObjective });
    }
  };

  const testBack = (which: 'pre' | 'post') => setJourney((j) => ({ ...j, [which]: { ...j[which], cur: Math.max(0, j[which].cur - 1) } }));

  const headerAttempt = (p: Problem, text: string, v: HeaderVerdict, track: Track) => {
    log('header_attempt', { problem: p.id, track, answer: text, expected: `${p.v} ${p.op} ${p.bound}`, correct: v.correct, misconception: v.misconception, variant: v.variant, values: v.run.values.slice(0, 12).join(' ') });
    const update = (h: Record<string, HeaderState>) => {
      const cur = h[p.id] ?? { attempts: [], done: false };
      return { ...h, [p.id]: { attempts: [...cur.attempts, { text, correct: v.correct, variant: v.variant }], done: cur.done || v.correct } };
    };
    if (track === 'try') setTryHeaders(update);
    else setJourney((j) => touch({ ...j, headers: update(j.headers) }));
  };
  const headerReveal = (p: Problem, track: Track) => {
    log('header_shown', { problem: p.id, track });
    const update = (h: Record<string, HeaderState>) => ({ ...h, [p.id]: { attempts: h[p.id]?.attempts ?? [], done: true } });
    if (track === 'try') setTryHeaders(update);
    else setJourney((j) => ({ ...j, headers: update(j.headers) }));
  };
  const headerRestart = (p: Problem, track: Track) => {
    const drop = (h: Record<string, HeaderState>) => {
      const { [p.id]: _gone, ...rest } = h;
      return rest;
    };
    if (track === 'try') setTryHeaders(drop);
    else setJourney((j) => ({ ...j, headers: drop(j.headers) }));
    const key = `header:${track}:${p.id}`;
    setRestarts((r) => ({ ...r, [key]: (r[key] ?? 0) + 1 }));
    log('problem_restart', { problem: p.id, track });
  };

  const cpChange = (id: string, e: CheckpointEntry) => setJourney((j) => touch({ ...j, checkpoint: { ...j.checkpoint, entries: { ...j.checkpoint.entries, [id]: e } } }));
  const cpSubmit = () => {
    const j = journeyRef.current;
    let right = 0;
    for (const id of CHECKPOINT) {
      const p = byId(id) as Problem;
      const e = j.checkpoint.entries[id];
      for (const q of CP_QUESTIONS) {
        const v = judgeCheckpoint(p, q.key, e?.[q.key] ?? '');
        if (v.correct) right++;
        log('checkpoint_answer', { problem: id, slot: q.key, answer: v.given, expected: v.expected, correct: v.correct, misconception: v.misconception, variant: v.variant });
      }
    }
    log('checkpoint_submit', { right, total: CHECKPOINT.length * CP_QUESTIONS.length });
    setJourney((x) => ({ ...x, checkpoint: { ...x.checkpoint, submitted: true } }));
    go({ name: 'checkpoint' });
  };

  const ruleSave = (text: string) => {
    log('counting_rule', { text, chars: text.length, skipped: !text });
    setJourney((j) => ({ ...j, rule: { text, stage: 'review' } }));
  };
  const ruleFinish = () => {
    const j = setJourney((x) => ({ ...x, rule: { ...x.rule, stage: 'done' } }));
    const pre = j.pre.submitted ? scoreForm(formFor(j, 'pre'), j.pre.answers) : null;
    const post = j.post.submitted ? scoreForm(formFor(j, 'post'), j.post.answers) : null;
    const minutes = j.startedAt ? Math.round((Date.now() - Date.parse(j.startedAt)) / 60000) : null;
    log('journey_done', { condition, order: j.order, pre: pre?.right ?? null, post: post?.right ?? null, minutes });
    go({ name: 'done' });
  };

  // ---------------------------------------------------------------------------
  // Where the learner is

  const mainSession = (p: Problem) => sessions[keyOf(p, modeFor(p, condition))];
  const headerLive = (p: Problem) => p.role === 'header' && condition === 'predict';
  const problemDone = (p: Problem): boolean => {
    if (p.role === 'checkpoint') return entryComplete(journey.checkpoint.entries[p.id]);
    if (headerLive(p)) return Boolean(journey.headers[p.id]?.done);
    return mainSession(p)?.stage === 'done';
  };
  const done = STAGES.map((st) => {
    switch (st.route.name) {
      case 'pretest':
        return journey.pre.submitted;
      case 'orientation':
        return journey.orientationDone;
      case 'problem':
        return problemDone(PROBLEMS[st.route.index - 1]);
      case 'checkpoint':
        return journey.checkpoint.submitted;
      case 'posttest':
        return journey.post.submitted;
      case 'rule':
      case 'done':
        return journey.rule.stage === 'done';
      default:
        return false;
    }
  });
  const fr = frontier(done);
  const curIdx = stageIndex(route);
  const views: StageView[] = STAGES.map((stage, k) => ({ stage, state: k === curIdx ? 'current' : done[k] ? 'done' : 'todo', open: notes || k <= fr }));
  const finished = journey.rule.stage === 'done';

  /** Misconceptions met before problem n (1 based), so their feedback can start short. */
  const metBefore = (n: number): MisconceptionId[] => {
    const out = new Set<MisconceptionId>();
    PROBLEMS.slice(0, Math.max(0, n - 1)).forEach((p) => {
      if (headerLive(p)) {
        for (const a of journey.headers[p.id]?.attempts ?? []) {
          const v = verdictFor(p, a.text);
          if (v?.misconception) out.add(v.misconception);
        }
      } else if (p.role !== 'checkpoint') metIn(mainSession(p)).forEach((m) => out.add(m));
    });
    return [...out];
  };

  const nextAfter = (k: number): { go: () => void; label: string } => {
    const nxt = STAGES[k + 1];
    if (!nxt) return { go: () => go({ name: 'done' }), label: 'See your summary' };
    const r = nxt.route;
    if (r.name === 'problem') {
      const p = PROBLEMS[r.index - 1];
      return { go: () => go(r), label: p.role === 'checkpoint' ? 'Start the checkpoint' : p.role === 'header' && condition === 'predict' && PROBLEMS[r.index - 2]?.role !== 'header' ? 'Next: write a loop yourself' : 'Next problem' };
    }
    return { go: () => go(r), label: nxt.label };
  };

  // ---------------------------------------------------------------------------
  // Screens

  const problemScreen = (p: Problem, track: Track, onNext: () => void, nextLabel: string) => {
    const mode = modeFor(p, condition);
    const key = keyOf(p, mode, track);
    return (
      <ProblemScreen
        key={`${key}#${restarts[key] ?? 0}`}
        p={p}
        t={traceOf(p)}
        s={sessions[key] ?? initSession(p, mode, traceOf(p))}
        act={(a) => act(p, mode, track, a)}
        onNext={onNext}
        nextLabel={nextLabel}
        onRestart={() => restart(p, mode, track)}
        brief={track === 'main' ? metBefore(problemNumber(p.id)) : []}
      />
    );
  };

  const doneData = () => {
    const hits = new Map<MisconceptionId, number>();
    const add = (m: MisconceptionId | null, n = 1) => {
      if (m) hits.set(m, (hits.get(m) ?? 0) + n);
    };
    let asked = 0;
    let right = 0;
    const rows: DoneRow[] = PROBLEMS.map((p, k) => {
      const n = k + 1;
      const base = { n, title: p.title, href: href({ name: 'problem', index: n }) };
      if (p.role === 'checkpoint') {
        const e = journey.checkpoint.entries[p.id];
        if (!journey.checkpoint.submitted) return { ...base, kind: 'Checkpoint', status: entryComplete(e) ? 'Answered' : 'Not answered', done: entryComplete(e) };
        let r = 0;
        for (const q of CP_QUESTIONS) {
          const v = judgeCheckpoint(p, q.key, e?.[q.key] ?? '');
          if (v.correct) r++;
          else add(v.misconception);
        }
        return { ...base, kind: 'Checkpoint', status: `${r} of ${CP_QUESTIONS.length} right`, done: true };
      }
      if (headerLive(p)) {
        const h = journey.headers[p.id];
        for (const a of h?.attempts ?? []) add(verdictFor(p, a.text)?.misconception ?? null);
        const tries = h?.attempts.length ?? 0;
        const solved = h?.attempts.some((a) => a.correct);
        return { ...base, kind: KIND_LABEL.header, status: solved ? `Solved in ${tries === 1 ? '1 try' : `${tries} tries`}` : h?.done ? 'Shown a working check' : 'Not finished', done: Boolean(h?.done) };
      }
      const mode = modeFor(p, condition);
      const s = mainSession(p);
      const sc = s ? score(s) : null;
      const cv = s ? countVerdict(s) : null;
      if (s) {
        for (const m of sc?.misconceptions ?? []) add(m.id as MisconceptionId, m.count);
        if (cv && !cv.correct && s.stage === 'done') add(cv.misconception);
        asked += sc?.asked ?? 0;
        right += sc?.right ?? 0;
      }
      const isDone = s?.stage === 'done';
      const status = !isDone ? 'Not finished' : sc && sc.asked ? `${sc.right} of ${sc.asked} steps${cv ? `, pass count ${cv.correct ? 'right' : 'off'}` : ''}` : mode === 'watch' ? 'Stepped through' : 'Worked through';
      return { ...base, kind: p.role === 'header' ? KIND_LABEL.header : MODE_LABEL[mode], status, done: isDone };
    });
    const pre = journey.pre.submitted ? scoreForm(formFor(journey, 'pre'), journey.pre.answers) : null;
    const post = journey.post.submitted ? scoreForm(formFor(journey, 'post'), journey.post.answers) : null;
    return { hits, rows, asked, right, pre, post };
  };

  const resume = (() => {
    const any = journey.startedAt || journey.pre.cur > 0 || Object.keys(sessions).some((k) => !k.startsWith('try:'));
    if (!any) return null;
    if (finished) return { href: href({ name: 'done' }), label: 'your summary' };
    const st = STAGES[fr];
    return { href: href(st.route), label: st.label };
  })();

  let screen: React.ReactNode;
  if (curIdx >= 0 && curIdx > fr && !notes) {
    const st = STAGES[fr];
    screen = (
      <main className="page" id="main">
        <h1>Not yet</h1>
        <p className="lede">This part of LoopLens opens once you get there. You're up to: {st.label}.</p>
        <p>
          <a className="btn btn-primary" href={href(st.route)}>
            Go to {st.label}
          </a>
        </p>
      </main>
    );
  } else
    switch (route.name) {
      case 'start':
        screen = <Start resume={resume} onStartOver={restartAll} />;
        break;
      case 'pretest':
      case 'posttest': {
        const which = route.name === 'pretest' ? 'pre' : 'post';
        screen = (
          <TestScreen
            key={`${which}#${restarts.journey ?? 0}`}
            which={which}
            form={formFor(journey, which)}
            run={journey[which]}
            onSave={(it, a, c, ms) => saveItem(which, it, a, c, ms)}
            onSkip={(it, ms) => saveItem(which, it, null, null, ms)}
            onBack={() => testBack(which)}
            onNext={() => go(which === 'pre' ? { name: 'orientation' } : { name: 'rule' })}
          />
        );
        break;
      }
      case 'orientation':
        screen = (
          <Orientation
            onDone={() => {
              setJourney((j) => touch({ ...j, orientationDone: true }));
              go({ name: 'problem', index: 1 });
            }}
          />
        );
        break;
      case 'problem': {
        const p = PROBLEMS[route.index - 1];
        if (!p) {
          screen = <NotFound />;
          break;
        }
        const k = stageIndex(route);
        const next = nextAfter(k);
        if (p.role === 'checkpoint') {
          screen = <CheckpointScreen key={p.id} p={p} entry={journey.checkpoint.entries[p.id]} submitted={journey.checkpoint.submitted} onChange={(e) => cpChange(p.id, e)} onNext={next.go} onSubmit={cpSubmit} />;
        } else if (headerLive(p)) {
          const key = `header:main:${p.id}`;
          screen = (
            <HeaderScreen
              key={`${key}#${restarts[key] ?? 0}#${restarts.journey ?? 0}`}
              p={p}
              state={journey.headers[p.id]}
              brief={metBefore(route.index)}
              onAttempt={(text, v) => headerAttempt(p, text, v, 'main')}
              onReveal={() => headerReveal(p, 'main')}
              onNext={next.go}
              nextLabel={next.label}
              onRestart={() => headerRestart(p, 'main')}
            />
          );
        } else screen = problemScreen(p, 'main', next.go, next.label);
        break;
      }
      case 'checkpoint':
        screen = <CheckpointResults entries={journey.checkpoint.entries} submitted={journey.checkpoint.submitted} brief={metBefore(PROBLEMS.length + 1)} onNext={() => go({ name: 'posttest' })} />;
        break;
      case 'rule':
        screen = <RuleScreen key={`rule#${restarts.journey ?? 0}`} text={journey.rule.text} stage={journey.rule.stage} onSave={ruleSave} onFinish={ruleFinish} />;
        break;
      case 'done': {
        const d = doneData();
        const st = STAGES[fr];
        screen = <Done condition={condition} finished={finished} pre={d.pre} post={d.post} hits={d.hits} ruleText={journey.rule.text} rows={d.rows} stepsAsked={d.asked} stepsRight={d.right} next={finished ? null : { href: href(st.route), label: `Continue: ${st.label}` }} onRestartAll={restartAll} />;
        break;
      }
      case 'bank':
        screen = <Bank />;
        break;
      case 'evaluation':
        screen = <Evaluation />;
        break;
      case 'try': {
        const p = byId(route.id);
        if (!p) {
          screen = <NotFound />;
          break;
        }
        const back = () => go({ name: 'bank' });
        if (p.role === 'checkpoint') screen = <CheckpointTry key={p.id} p={p} onBack={back} />;
        else if (headerLive(p)) {
          const key = `header:try:${p.id}`;
          screen = (
            <HeaderScreen
              key={`${key}#${restarts[key] ?? 0}`}
              p={p}
              state={tryHeaders[p.id]}
              brief={[]}
              onAttempt={(text, v) => headerAttempt(p, text, v, 'try')}
              onReveal={() => headerReveal(p, 'try')}
              onNext={back}
              nextLabel="Back to the problem bank"
              onRestart={() => headerRestart(p, 'try')}
            />
          );
        } else screen = problemScreen(p, 'try', back, 'Back to the problem bank');
        break;
      }
    }

  return (
    <NotesContext.Provider value={notes}>
      <a className="skip" href="#main" onClick={skipToMain}>
        Skip to content
      </a>
      <div id={ANNOUNCER_ID} className="sr-only" aria-live="polite" aria-atomic="true" />
      <TopBar views={curIdx >= 0 ? views : undefined} current={curIdx} notes={notes} onNotes={() => setNotes((x) => !x)} dark={theme === 'dark'} onTheme={toggleTheme} condition={condition} onCondition={switchCondition} />
      {screen}
    </NotesContext.Provider>
  );
}

function NotFound() {
  return (
    <main className="page" id="main">
      <h1>That page isn't part of LoopLens</h1>
      <p>
        <a href={href({ name: 'start' })}>Go to the start</a> or <a href={href({ name: 'bank' })}>open the problem bank</a>.
      </p>
    </main>
  );
}

