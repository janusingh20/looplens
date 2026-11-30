# Changelog

## 1.0: Milestone 3, frozen for evaluation (November 29, 2026)

* **Evaluation page** (`#evaluation`, linked from the start page and the Jump to menu): the design, the research questions, the alignment table, and every analysis step of the plan, run on a log. RQ1: Wilcoxon signed rank, rank biserial correlation, normalized gain. RQ2: Mann Whitney U on gains with a bootstrap interval, plus a one row per participant CSV for the ANCOVA in R. RQ3: learning curves for M1 to M5 by practice opportunity, sure versus unsure test errors, checkpoint, written rules. RQ4: median time per screen, completion, drop off. Form check: Form A versus Form B on the pre test, item pair by item pair.
* **Three data sources** for the analysis: a simulated study (24 made up participants, `src/eval/simulate.ts`, clearly labeled as not results), this browser's log, or exported JSON logs from other browsers.
* **Study link:** `?study` assigns Predict or Watch at random, once per browser.
* **One anonymous id per participant:** kept across reloads and tabs until Start over, so the analysis can group a participant's events.
* **Watch participants** are offered the full version on their summary page.
* **Frozen:** the problems, feedback messages, and test items are unchanged from Milestone 2 and stay that way while data is collected.
* `docs/evaluation_plan.md`, the Evaluation file. Statistics checked against SciPy in `src/eval/eval.test.ts` (55 tests in all).

## Milestone 2: the full experience (November 15, 2026)

* Pre test and post test inside LoopLens (Forms A and B, random order, confidence on every item), warm up, 14 problems, checkpoint, your rule, the boundary rules checklist, the Watch condition, and the anonymous log.
* Phase questions fade from problem 6; feedback starts short after the first time.
* Header problems 10 and 11; checkpoint problems 12 to 14 with feedback after all three.
* `LoopLens.html`, the whole app in one file.
* All 14 traces and all 20 test answer keys checked on OpenJDK 21.

## Milestone 1: a working slice (October 28, 2026)

* The tracing interface, the worked example, two faded examples, the first problem on your own, and misconception feedback for M1 to M5.
* The OpenJDK check of every trace, in CI.
