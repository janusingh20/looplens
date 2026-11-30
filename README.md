# LoopLens

A step based tracing tutor for Java `for` loop boundaries. The learner predicts every step of a short loop before Java runs it: which phase runs next, and what it does. When a prediction is off, LoopLens names the misconception behind it and explains the step with the real values.

CS6460 Educational Technology, Fall 2026. **Version 1.0, frozen for evaluation** (Milestone 3, see [`CHANGELOG.md`](CHANGELOG.md)).

**To run it, open `LoopLens.html` in any browser.** It is the whole app in one file: no install, no server, no account. (`npm run build:file` makes it.)

**Live site:** the link under About on this repo's GitHub page.

## What is new in Milestone 3: the evaluation

| Piece | What it does | Status |
| --- | --- | --- |
| Evaluation page | `#evaluation` (start page, or Jump to): the design, RQ1 to RQ4, the alignment table, and how each result would be read | Done |
| The analysis, run | Every analysis step of the plan on a log: Wilcoxon signed rank, rank biserial, normalized gain (RQ1); Mann Whitney U on gains with a bootstrap interval (RQ2); learning curves for M1 to M5 and sure versus unsure errors (RQ3); time per screen, completion, drop off (RQ4); a Form A versus Form B check | Done |
| Three data sources | A simulated study (24 made up participants, labeled as not results), this browser's log, or JSON logs exported from other browsers; one row per participant CSV for the ANCOVA in R | Done |
| Study link | `LoopLens.html?study` assigns Predict or Watch at random, once per browser; Watch participants are offered the full version at the end | Done |
| Frozen version 1.0 | Problems, feedback messages, and test items stay fixed while data is collected | Done |
| Evaluation file | [`docs/evaluation_plan.md`](docs/evaluation_plan.md): the plan, both forms, the analysis steps, and how to run them | Done |

No study runs this term: the evaluation is the plan for the final report, and every step of it is built and tested.

## The full experience (Milestone 2, unchanged in 1.0)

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

## Changes since Milestone 2

1. **The evaluation is built, not only written:** the Evaluation page runs every analysis step of the plan.
2. **Checkpoint feedback stays after all three answers** (retrieval first; RQ3 compares the checkpoint across conditions).
3. **Short repeat feedback stays;** the learning curves will show whether a misconception keeps coming back after the short version.
4. **Form difficulty is checked** on the pre test, item pair by item pair.
5. **Six problems on your own stay;** RQ4 measures the time on each screen, and the proposal's cut order still stands if a session runs long.
6. **One anonymous id per participant,** kept until Start over, and a **study link** with random assignment.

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
* `#evaluation` is the evaluation plan and the analysis; it opens on the simulated study.
* Without design notes, a learner can only go as far as they have reached.
* `#bank` lists all 14 problems with their OpenJDK result, both test forms with their keys, every feedback message (full and one line), and the anonymous event log.
* Progress is kept in this browser. **Start over** on the start page or the summary clears it; a private window also starts fresh.

Keys: in the trace table, **I**, **C**, **B**, **U**, **E** pick the phase that runs next and **T** or **F** answer a check; **Enter**, **Space**, or the right arrow steps through a worked example. The letter keys work while focus is in the trace table.

## Work on it

Needs Node 22.12 or newer. The Java check also needs a JDK (17 or newer).

```bash
npm ci
npm run dev           # http://localhost:5173
npm test              # simulator, misconception rules, header checks, test scoring, journey state, evaluation statistics
npm run verify:java   # runs every problem and every test key on your JDK
npm run build:file    # builds LoopLens.html, the one file version
```

## How the Java check works

Each problem is a small spec in `src/content/problems.ts`. From that one spec, `src/sim/codegen.ts` writes the Java the learner sees, `src/sim/simulate.ts` produces the trace the interface shows, and `src/sim/java.ts` wraps the exact same loop in logging probes. `scripts/verify-java.ts` runs every problem on the JDK and compares Java's transcript with the simulator's character for character. It also runs all twenty test items (and every check a header item accepts or lists as a signature) to confirm the answer keys. It writes `public/verification.json`, which the problem bank page shows.

The workflow in `.github/workflows/ci.yml` runs the same check, the tests, and the build on every push if the project is ever put on GitHub (it can also publish to GitHub Pages; nothing about the app depends on it).

## How the feedback works

LoopLens is an example tracing tutor (Aleven 2009): it compares each prediction with the correct step and with authored wrong steps. The wrong steps come from five buggy rules, one per misconception, applied to the true state at every step (`src/sim/diagnose.ts`). A wrong answer that matches a buggy rule gets that misconception's message, filled in with the real values (`src/content/feedback.ts`). Header checks are judged by running them (`src/sim/header.ts`); checkpoint answers go through the same buggy rules.

## How the evaluation works

`src/eval/participants.ts` turns any LoopLens log into one record per participant, `src/eval/analyze.ts` runs the plan's analysis steps on those records, and `src/eval/stats.ts` holds the statistics, checked against SciPy in `src/eval/eval.test.ts`. `src/eval/simulate.ts` generates the simulated study for a dry run. The page shows the results and offers a CSV for R; [`docs/evaluation_plan.md`](docs/evaluation_plan.md) has the R lines for the ANCOVA.

## Project layout

```
src/
  sim/          simulator, code generation, Java probes, misconception rules, header checks, session state (unit tested)
  content/      problem bank, feedback messages (full and one line), test forms A and B
  components/   code panel, trace table, answer inputs, feedback, diagrams, top bar
  screens/      start, pre and post test, warm up, problem, header, checkpoint, rule, summary, problem bank, evaluation
  lib/          journey state, stages, anonymous log, routing, preferences
  eval/         participants from the log, the analysis steps, statistics, the simulated study (unit tested)
scripts/        verify-java.ts (OpenJDK check), export-bank.ts (docs/problem_bank.md), single-file.ts (LoopLens.html)
apps-script/    optional Google Apps Script endpoint that writes events to a Google Sheet
docs/           evaluation plan, design rationale, A3 test forms, problem bank
```

## Anonymous logging

Every test answer, prediction, header attempt, and checkpoint answer is recorded in the learner's browser with the problem, the answer, the misconception label, and the time taken, and listed on the problem bank page (download as CSV or JSON). No names, accounts, or IP addresses. Each browser gets one random participant id, kept until Start over. Sending events to a Google Sheet is optional: see `apps-script/README.md`.

## Timeline

| Week of | Work | Deliverable |
| --- | --- | --- |
| Oct 19 | Problem bank, feedback messages, draft A3 forms, simulator, OpenJDK check | Done |
| Oct 26 | Tracing interface and the worked example | Milestone 1: working slice |
| Nov 2 to 15 | Every stage of the experience, the changes from Milestone 1 feedback, an end to end check of every path | Milestone 2: full experience |
| Nov 16 | Evaluation file (the plan, both forms, the analysis steps) | Done |
| Nov 23 to 29 | Freeze version 1.0; the analysis built and dry run on simulated data | Milestone 3: frozen prototype, evaluation plan |
| Nov 30 | Report, video, instructions | Final submission |
