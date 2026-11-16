# LoopLens

A step based tracing tutor for Java `for` loop boundaries. The learner predicts every step of a short loop before Java runs it: which phase runs next, and what it does. When a prediction is off, LoopLens names the misconception behind it and explains the step with the real values.

CS6460 Educational Technology, Fall 2026.

**To run it, open `LoopLens.html` in any browser.** It is the whole app in one file: no install, no server, no account. (`npm run build:file` makes it.)

**Live site:** the link under About on this repo's GitHub page.

## What is in Milestone 2: the full experience

| Stage | What the learner does | Status |
| --- | --- | --- |
| Pre test | Ten items (Form A or B, random order), each with a 1 to 4 confidence rating, no feedback | Done |
| Warm up | The four phases (and exit) as subgoal labels, a phase cycle diagram, two prerequisite checks | Done |
| Examples | P01 worked example with a self explanation prompt; P02 and P03 faded (backward fading) | Done |
| On your own | P04 to P09: predict the pass count, then the phase and value of every step, with M1 to M5 feedback. From P06 on, the phase is asked only on the first and last passes | Done |
| Write the header | P10 and P11: the learner types the check, LoopLens runs it and shows the trace; any check that gives the target values counts | Done |
| Checkpoint | P12 to P14: passes, the value that ends the loop, and the output, with no trace table; feedback waits until all three are submitted | Done |
| Post test | The other form, same format | Done |
| Your rule | The learner writes a rule for counting passes and compares it with one way to say it | Done |
| Summary | The five boundary rules as a checklist, the ones this learner hit most first; pre and post scores side by side; copy or print | Done |
| Evidence | Anonymous event log of every answer (problem bank page, download as CSV or JSON); optional Google Sheet endpoint in `apps-script/` | Done |
| Watch condition | Same problems and table, no predictions, no feedback (Jump to menu with design notes on, or `?condition=watch`) | Done |
| Java check | All 14 traces and all 20 test answer keys run on OpenJDK 21 and match | Done |

## Changes since Milestone 1

Each one answers a question asked in the Milestone 1 video.

1. **Shorter feedback the second time.** The first time a learner meets a misconception, the full explanation shows. After that, one line and the rule, with the full explanation one click away (Shute 2008: elaborated feedback in manageable units).
2. **Phase questions fade from problem 6.** The phase is asked only on the first and last passes, where M3 and M4 show up; the middle passes show it (Renkl 2003). Problem 6 drops from 30 predictions to 24.
3. **The pass count stays hidden until after the trace,** and the new counting rule prompt at the end has the learner state the rule in their own words.
4. **The evaluation stays a plan.** No study runs this term. Everything it needs is built: both test forms, the Watch condition, and the log.

## The five misconceptions

| | Misconception | Where LoopLens catches it |
| --- | --- | --- |
| M1 | Counting passes from the upper bound, ignoring the start and the step | The pass count prediction before each problem on your own; checkpoint passes |
| M2 | Treating `<` and `<=` (or `>` and `>=`) as the same check | The check where `i` lands exactly on the bound; a header check one pass short or extra |
| M3 | Running the phases in the wrong order | Every "what runs next?" prediction, the first value of `i`, body values computed with the updated `i` |
| M4 | Expecting the loop variable to end at the last value the body used | The final update; choosing "exit" right after the last body; the checkpoint's "where the loop ends" |
| M5 | Assuming the body runs at least once | A first check that is already false; a zero pass checkpoint |

## Demo tools (for the video and for reviewers)

* **Design notes** (top right) shows the course concept behind each part of the screen, and adds a **Jump to** menu with every stage and a Predict or Watch switch.
* Without design notes, a learner can only go as far as they have reached.
* `#bank` lists all 14 problems with their OpenJDK result, both test forms with their keys, every feedback message (full and one line), and the anonymous event log.
* Progress is kept in this browser. **Start over** on the start page or the summary clears it; a private window also starts fresh.

Keys: in the trace table, **I**, **C**, **B**, **U**, **E** pick the phase that runs next and **T** or **F** answer a check; **Enter**, **Space**, or the right arrow steps through a worked example. The letter keys work while focus is in the trace table.

## Work on it

Needs Node 22.12 or newer. The Java check also needs a JDK (17 or newer).

```bash
npm ci
npm run dev           # http://localhost:5173
npm test              # simulator, misconception rules, header checks, test scoring, journey state
npm run verify:java   # runs every problem and every test key on your JDK
npm run build:file    # builds LoopLens.html, the one file version
```

## How the Java check works

Each problem is a small spec in `src/content/problems.ts`. From that one spec, `src/sim/codegen.ts` writes the Java the learner sees, `src/sim/simulate.ts` produces the trace the interface shows, and `src/sim/java.ts` wraps the exact same loop in logging probes. `scripts/verify-java.ts` runs every problem on the JDK and compares Java's transcript with the simulator's character for character. It also runs all twenty test items (and every check a header item accepts or lists as a signature) to confirm the answer keys. It writes `public/verification.json`, which the problem bank page shows.

The workflow in `.github/workflows/ci.yml` runs the same check, the tests, and the build on every push if the project is ever put on GitHub (it can also publish to GitHub Pages; nothing about the app depends on it).

## How the feedback works

LoopLens is an example tracing tutor (Aleven 2009): it compares each prediction with the correct step and with authored wrong steps. The wrong steps come from five buggy rules, one per misconception, applied to the true state at every step (`src/sim/diagnose.ts`). A wrong answer that matches a buggy rule gets that misconception's message, filled in with the real values (`src/content/feedback.ts`). Header checks are judged by running them (`src/sim/header.ts`); checkpoint answers go through the same buggy rules.

## Project layout

```
src/
  sim/          simulator, code generation, Java probes, misconception rules, header checks, session state (unit tested)
  content/      problem bank, feedback messages (full and one line), test forms A and B
  components/   code panel, trace table, answer inputs, feedback, diagrams, top bar
  screens/      start, pre and post test, warm up, problem, header, checkpoint, rule, summary, problem bank
  lib/          journey state, stages, anonymous log, routing, preferences
scripts/        verify-java.ts (OpenJDK check), export-bank.ts (docs/problem_bank.md), single-file.ts (LoopLens.html)
apps-script/    optional Google Apps Script endpoint that writes events to a Google Sheet
docs/           design rationale, A3 test forms, problem bank
```

## Anonymous logging

Every test answer, prediction, header attempt, and checkpoint answer is recorded in the learner's browser with the problem, the answer, the misconception label, and the time taken, and listed on the problem bank page (download as CSV or JSON). No names, accounts, or IP addresses. Sending events to a Google Sheet is optional: see `apps-script/README.md`.

## Timeline

| Week of | Work | Deliverable |
| --- | --- | --- |
| Oct 19 | Problem bank, feedback messages, draft A3 forms, simulator, OpenJDK check | Done |
| Oct 26 | Tracing interface and the worked example | Milestone 1: working slice |
| Nov 2 to 15 | Every stage of the experience, the changes from Milestone 1 feedback, an end to end check of every path | Milestone 2: full experience |
| Nov 16 | Evaluation file (the plan, both forms, the analysis steps); fixes from Milestone 2 feedback | Evaluation draft |
| Nov 23 | Freeze; report | Milestone 3: frozen prototype, evaluation plan |
| Nov 30 | Report, video, instructions | Final submission |
