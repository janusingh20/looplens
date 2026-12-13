# LoopLens

LoopLens helps beginners trace Java for loops. Learners predict values, explain the last update, write conditions and complete a three-problem checkpoint. The evaluation page uses simulated data. No learner study has run.

## CS 6460 final project

The final lesson is version 1.0, dated December 13, 2026. Start with **Predict** for the full practice experience. **Design notes** opens a menu for reviewing individual problems. The default build stores answers in the browser.

## Build and test

Use Node.js 24, npm and JDK 21. Run the commands from the directory containing package.json.

1. Run `npm ci` to install the locked dependencies.
2. Run `npm test` for the unit tests.
3. Run `npm run verify:java` to check 14 problem traces and 20 test keys against Java. This generates public/verification.json.
4. Run `npm run build` to type-check and build the web app in dist.
5. Run `npm run preview` to preview the build. For an offline copy, run `npm run build:file` after verification.

## Deployment

The Check traces and deploy workflow tests every push to main, runs the Java checks, and builds the site. It publishes dist to GitHub Pages after the checks pass. Pull requests run the checks without deploying. The verification report records the short commit ID and workflow URL. Keep remote logging disabled for this build.
