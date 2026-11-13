---
id: M22
title: A smaller harness that keeps projects clean, and the last editor parts
requires: []
---

Runs end to end:

## Goal

The harness removes waste in each project, uses the wait time of an agent, loads fewer tokens, and proves 'done' as a user. The editor has its last parts. Plan: .factory/plans/clean-verify-editor-plan.md (D159).

## Ships when

- [x] Versions 43 and 44: parts 0 and 1 of the plan, in the 9 projects. Help text is smaller, the CLI has 292 more lines.
- [x] Versions 45 to 48, in the 9 projects: part 2 (the recipe and the feature map in one file, the second agent, checks from corrections, step lists) and the removals (host wiring, 2 skills).
- [x] Versions 45 to 48: part 5 (session grading, old decisions retired, the rule test, the second measurement).
- [x] The editor parts are in the installed app.
- [x] The clean-up tickets are on the boards of the 4 projects.

## Parked findings

- 2026-11-13 (C039) Four CLI defects came from the old app board (madhoobing-harness-ui/.factory, now removed). Each one still occurs with the CLI of madhoob-harness in a scratch project: (1) old B009: `ticket new --milestone M1` accepts a milestone whose Goal is still the scaffold text; (2) old B010: a ticket file with broken frontmatter lists with an empty title, and no error names it; (3) old B012: a title with a colon or quotes goes into the frontmatter with no YAML quoting; (4) old C007: a file name is cut in the middle of a word (example: `C039-the-record-is-true-old-decisions-retired-the-neste.md`).
- 2026-11-13 (C039) Old B017 from the same board: the `./factory` shim runs `node` from PATH, so a shell without node on PATH cannot run the board. Still true.
- 2026-11-13 (C039) Title-only stubs from the same board that nobody checked again: B011 milestone ids are unpadded and reusable after a rename; B013 the milestone-complete message fires again when a ticket leaves done and comes back; B014 help ignores --project and an unknown --with name; B015 missing-skill false alarms on a hand-edited agreement; F016 a way out of a blocked chain (unblock, cycle names); F018 the app resumes a session after sleep or network loss; C009 old files in .factory/state; C011 em dashes in the frontend-design skill (still true). Their text is in git history at commit 04cd0ba.
- 2026-11-13 (F100) The app reads the "Try it yourself" section of memory.md for its Workspace panel (madhoobing-harness-ui/src/core/factory.ts:177-192, Workspace.tsx:251). From version 45 a new project has no such section: the recipe is in .factory/verify.md. The panel shows "Nothing here yet" for a new project until the app reads verify.md.
- 2026-11-13: 9 app check scripts (`_wheel`, `browser-zoom-check`, `create-check`, `e2e`, `evidence-check`, `overlay-check`, `review-check`, `skills-check`, `scroll-repro`) stop each dev Electron process of this repo by a name pattern, not by pid. A check of one agent can stop the app instance of another agent. `handy-check` now stops only its own pid. The installed app is not matched by that pattern.
- 2026-11-13: session grading found two lessons for the harness itself: after an agent makes a file for the user it does not open it (the user asked "open it" 6 times), and a long run gives no short progress line (status questions rose from 4 to 12 per 100 messages).
- 2026-11-13: a helper agent in Forge spent 2 hours on live proof after 22 minutes of code: 85 minutes of waits on live checks, 46 failed results. Forge has no local test mode. Proposed for the harness: the recipe says to prove locally first and live one time, and the main agent reports a helper agent that passes 60 minutes.
- 2026-11-13: the link finder of the Try it yourself panel keeps a comma or a period at the end of a link.
