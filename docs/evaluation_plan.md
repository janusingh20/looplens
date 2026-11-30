# Evaluation plan

The Evaluation file promised in the proposal (section 5, the plan; both test forms; the analysis steps). LoopLens **version 1.0 was frozen for evaluation on November 29, 2026.** No study runs this term. Everything the plan needs is built, and the analysis runs inside LoopLens: open `LoopLens.html#evaluation`, or choose **Evaluation plan and analysis** on the start page.

## Design

A randomized comparison of two versions of LoopLens, each with a pre test and a post test (Campbell and Stanley 1963, pretest posttest control group design).

* **Predict** is LoopLens as built: the learner predicts each step and gets misconception feedback.
* **Watch** shows the same problems in the same order with the same trace table, one click at a time, with no predictions and no feedback. It stands in for the watch only visualizers set aside in the proposal.

Content and interface stay the same and only the engagement changes, so a difference in learning points to prediction and feedback (Naps et al. 2002; Hundhausen et al. 2002; Chi and Wylie 2014).

## Participants

* 20 to 40 novice adults, reached through CS1 instructors, online Java learner communities, and personal and professional contacts.
* Assignment: the study link `LoopLens.html?study` assigns Predict or Watch at random, once per browser, and keeps it. This is simple randomization with no server, so the groups can end up uneven; the analysis reports both group sizes.
* Anyone scoring 9 or 10 out of 10 on the pre test is analyzed separately (a ceiling score).
* Watch participants are offered the full version on their summary page after the post test.
* Answers are saved without names (constraint C5). An IRB protocol is needed before collecting any data from outside the class.

## Procedure and data

Each participant works alone, in one sitting: pre test (Form A or B, at random), warm up, 14 problems, checkpoint, post test (the other form), and the counting rule. LoopLens logs everything automatically, so nobody fills in a separate survey.

| Event | What it records | Used for |
| --- | --- | --- |
| `session_start` | condition, form order, whether it came from the study link | grouping |
| `stage` | each screen the participant opens, with the time | RQ4 time per screen, drop off |
| `test_answer`, `test_submit` | each A3 answer, right or wrong, its misconception signature, the 1 to 4 confidence rating | RQ1, RQ2, RQ3 confidence, form check |
| `prediction` | each A1 prediction, right or wrong, the misconception label, milliseconds | RQ3 learning curves |
| `header_attempt` | each check typed on problems 10 and 11, with its label | RQ3 learning curves |
| `checkpoint_answer`, `checkpoint_submit` | each A2 answer and the total | RQ3 checkpoint |
| `counting_rule` | the rule in the participant's own words | RQ3 rules |
| `journey_done` | both scores and the total minutes | completion |

Each browser has one random anonymous participant id until **Start over**, which begins a new one. Events stay in the browser (download as JSON from the problem bank page) and can also go to a Google Sheet (`apps-script/README.md`).

## Instruments

* **A1:** every prediction in the faded and independent problems, and every check on the header problems, each labeled with the misconception it shows.
* **A2:** the checkpoint, problems 12 to 14, with no trace table and feedback after all three answers.
* **A3:** the pre and post test, two parallel forms of ten items with a confidence rating on each. Both forms, their keys, and their misconception signatures are in [`A3_test_forms.md`](A3_test_forms.md); every key is checked on OpenJDK by `npm run verify:java`.

## Alignment

| Objective | Practiced in | Assessed by | Evidence |
| --- | --- | --- | --- |
| LO1 Phase order | Warm up; phase questions in problems 1 and 4 to 8 | Practice (A1); test items with an M3 signature: A3, A4, A8, B3, B4, B8 | M3 curve; M3 errors on the tests |
| LO2 How many passes | Problems 1 to 9 | Practice (A1), checkpoint (A2); test items A1, A2, A7, B1, B2, B7 | M1, M2, M5 curves; LO2 gain |
| LO3 First, last, and ending values | Problems 1 to 7 and 9 | Practice (A1), checkpoint (A2); test items A3 to A6, B3 to B6 | M2, M4 curves; LO3 gain |
| LO4 Accumulator and output | Problems 1 to 5, 7, 8 | Practice (A1), checkpoint (A2); test items A7, A8, B7, B8 | LO4 gain; checkpoint output |
| LO5 Choose a header (transfer) | Problems 10 and 11 | Practice (A1); test items A9, A10, B9, B10 | LO5 gain; header checks |

Test items are named by form (A1 to A10, B1 to B10); the assessments are named A1 to A3 in the proposal. Constructive alignment (Biggs 1996): every objective is practiced, assessed, and backed by evidence. LO2 to LO5 are at the apply level of the revised taxonomy (Anderson and Krathwohl 2001), and so are their items.

## Research questions and analysis steps

These are exactly the steps the Evaluation page runs (`src/eval/analyze.ts`). Tests are two sided, with α = .05.

**RQ1: Do Predict learners improve?**
1. Take Predict participants who finished both tests. Set aside anyone at the ceiling (9 or 10 on the pre test).
2. Wilcoxon signed rank test on pre versus post scores: zero differences dropped, normal approximation with tie and continuity correction (the same as R's `wilcox.test` when scores tie). Effect size: matched pairs rank biserial correlation.
3. Normalized gain g = (mean post % minus mean pre %) / (100 minus mean pre %), the class average gain (Hake 1998).
4. Mean percent right by objective, LO2 to LO5, before and after.

*Reading a result:* a gain shows short term learning, but not yet its cause.

**RQ2: More than Watch learners?**
1. Gains (post minus pre) for both groups, ceiling scores set aside.
2. ANCOVA on the post test with the pre test as covariate, in R from the participant CSV (below). If its assumptions fail, Mann Whitney U on the gains, which the page runs, with the rank biserial correlation.
3. Mean difference in gains with a 95% percentile bootstrap interval (2,000 resamples).

*Reading a result:* Predict ahead of Watch points to prediction and feedback. With about 15 per group only large effects (d near 1.0) are detectable, so a null result is inconclusive.

**RQ3: Which misconceptions fade?**
1. Learning curves: for each misconception, its practice opportunities are the problems written to target it (each problem's `targets` in the bank), in journey order. At each participant's first, second, third opportunity, record whether the misconception showed in that problem. Plot the share of Predict participants who showed it at each opportunity.
2. Test errors by confidence: wrong A3 answers with each misconception's signature, given at confidence 3 or 4 (sure: a stable misconception) or 1 or 2 (unsure: a gap), before and after.
3. Checkpoint (A2) share right without the trace table, Predict and Watch.
4. Written rules, scored by hand as correct, partial, or wrong.

*Reading a result:* a flat curve or a confident error flags that misconception's feedback message for redesign.

**RQ4: Does the interface get in the way?**
1. Median time on each screen (one screen counts at most 20 minutes, so an idle tab does not swamp the median).
2. Completion rate, and where the participants who stopped were (the furthest screen they reached).

*Reading a result:* a drop off spike or an unusually slow problem marks a barrier to fix first.

**Form check: are Form A and Form B equally hard?** (a Milestone 2 question)
1. Pre test scores only, so practice can't hide a harder form: Form A versus Form B, Mann Whitney U.
2. Share right for each item pair (A1 with B1, and so on); flag pairs 25 points or more apart.

*Reading a result:* counterbalanced order already cancels a small overall difference; a pair far apart gets rewritten before the study.

## Running the analysis

1. Collect the logs: each participant's JSON (problem bank page, **Download as JSON**) or the Google Sheet.
2. Open `LoopLens.html#evaluation`, choose **Exported logs**, and load the files. Files are read in the browser and never uploaded.
3. Read RQ1 to RQ4 and the form check on the page.
4. **Download one row per participant (CSV)**, then in R:

```r
d <- read.csv("looplens-participants.csv")
d <- subset(d, !is.na(pre) & !is.na(post) & pre < 9)
summary(lm(post ~ pre + condition, data = d))                                   # ANCOVA (RQ2)
wilcox.test(d$gain[d$condition == "predict"], d$gain[d$condition == "watch"])  # fallback (RQ2)
```

## Dry run with simulated data

The page opens on a **simulated study**: 24 made up participants from `src/eval/simulate.ts`, so every step above can be checked end to end before any real data exists. They go through the same events and the same code as real participants. **These are not results.** The simulation assumes a held misconception shows 85% of the time it can, that one round of feedback repairs it 40% of the time, and that watching a problem repairs it 10% of the time. Any Predict advantage in that data comes from those assumptions. The statistics code is checked against SciPy in `src/eval/eval.test.ts`.

## The frozen version

Version 1.0 keeps the problems, the feedback messages, and the test items exactly as they are while data is collected, so every participant gets the same treatment and a change to the tool can't pass for a learning effect (the instrumentation threat, Campbell and Stanley 1963). Fixes found during the study are listed and saved for version 1.1, after data collection.

## What it won't tell us

* Retention: the post test comes right after practice.
* Behavior: whether learners use the rules in their own code (Kirkpatrick level 3). This study measures learning, level 2.
* Small and moderate effects: with 20 to 40 people, only large ones show.
* Typical students: volunteers may be more engaged than most, partly from novelty (Clark 1983).
* Reaction (level 1): there is no survey. Sessions are unproctored, though time per screen helps flag anyone who ran the code.

## Before a real study

* An IRB protocol.
* A small pilot of both forms for equal difficulty (the form check above, on real learners).
* A Google Sheet endpoint if logs should arrive on their own (`apps-script/README.md`).
