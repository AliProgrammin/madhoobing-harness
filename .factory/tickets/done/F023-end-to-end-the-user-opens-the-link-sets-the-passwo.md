---
id: F023
title: End to end: the user opens the link, sets the password and watches a TODO ticket
milestone: 
blocked-by: []
waiting-on:
owner: agent
milestone: M5
risk: high
blocked-by: [F022]
---

## Goal

The user's path works end to end, proved blind: open the link, set the password, see the TODO
project, watch the session, and see a new Orbit ticket arrive in it.

## Done when

- [ ] A blind verifier with only the milestone's "Ships when" list opens the link in Playwright
      at 390x844 and at 1440x900, completes setup with a token read on the VM by the
      orchestrator's script (never printed), signs in, and sees the TODO board, a file, an
      artifact and the terminal.
- [ ] A ticket filed in Orbit's TODO project appears as a typed brief in that terminal within
      two minutes, and the bridge's comment appears in Orbit.
- [ ] Screenshots of each step are attached as evidence to this ticket.
- [ ] The Mac app's `npm run check` is green on the same commit.

## Commits

- fd99788 board: M5 - the Harness app in the browser, served from the VM (F018-F023)
- e4e028a board: F022 in review with its proof, F023 in progress
- 4e6e3a7 F023: the dock header scrolls its pane chips on a phone instead of widening the page

## Proof round 2, 2026-09-04 15:50

`.factory/artifacts/verify-F023-round2.md`, 46 screenshots `F023-r2-*`. Every M5 and F023 line
PASS: setup, sign-in, board, file, artifact and terminal at both sizes; TODO-5 filed in Orbit,
the bridge's comment in 45 s, the brief in the session; the VM closed except the link; the Mac
app's `npm run check` green on commit 4199f39. One defect at 390 wide: the dock header with
several pane chips widened the page. Fixed in 4e6e3a7 (the chips scroll inside the header),
`web-check` 77/77 after it. The round's weaknesses are parked on M5.

## Evidence

- 2026-09-04 .factory/artifacts/F023-01-setup-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-01-setup-phone.png (local only)
- 2026-09-04 .factory/artifacts/F023-02-login-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-02-login-phone.png (local only)
- 2026-09-04 .factory/artifacts/F023-03-home-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-03-home-phone.png (local only)
- 2026-09-04 .factory/artifacts/F023-04-todo-project-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-04-todo-project-phone.png (local only)
- 2026-09-04 .factory/artifacts/F023-05-todo-open-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-06-todo-board-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-06-todo-board-phone.png (local only)
- 2026-09-04 .factory/artifacts/F023-06b-todo-board-phone-fullpage.png (local only)
- 2026-09-04 .factory/artifacts/F023-06c-todo-board-phone-after-drag.png (local only)
- 2026-09-04 .factory/artifacts/F023-07-files-list-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-08-file-open-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-08-file-open-phone.png (local only)
- 2026-09-04 .factory/artifacts/F023-09-artifacts-list-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-09-artifacts-list-phone.png (local only)
- 2026-09-04 .factory/artifacts/F023-10-artifact-open-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-10-artifact-open-phone.png (local only)
- 2026-09-04 .factory/artifacts/F023-11-shell-echo-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-11-shell-echo-phone.png (local only)
- 2026-09-04 .factory/artifacts/F023-11b-shell-tab-click-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-11c-shell-ls-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-12-terminal-todo-session-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-12-terminal-todo-session-phone.png (local only)
- 2026-09-04 .factory/artifacts/F023-13-herdr-keys-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-14-new-project-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-14-new-project-phone.png (local only)
- 2026-09-04 .factory/artifacts/F023-15-clone-repo-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-16-brief-in-terminal-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-16-brief-in-terminal-phone.png (local only)
- 2026-09-04 .factory/artifacts/F023-17-session-after-brief-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-17-session-after-brief-phone.png (local only)
- 2026-09-04 .factory/artifacts/F023-18-session-later-desktop.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-01-login.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-02-home.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-03-project-card.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-03-project.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-04-board.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-05-files.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-06-file-open.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-06b-allfiles.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-07-artifacts.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-08-artifact-open.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-09-reveal-click.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-10-shell-tab.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-10a-after-ctrlb-c.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-11-new-project.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-12-new-project-clone.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-13-clone-url-typed.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-14-watch-12.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-14-watch-18.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-14-watch-24.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-14-watch-30.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-14-watch-6.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-15-brief-in-terminal.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-16-card-reveal.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-desk-17-home-while-working.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-01-login.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-02-home-full.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-02-home.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-03-project-card.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-04-board.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-05-files.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-06-file-open.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-07-artifacts.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-08-artifact-open.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-09-terminal.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-09b-terminal-again.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-09c-terminal-scrolled-right.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-09d-terminal-overflow-run1.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-09d-terminal-overflow-run2.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-09d-terminal-overflow-run3.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-09d-terminal-overflow-run4.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-09d-terminal-overflow-run5.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-09e-terminal-fullpage.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-10-back-to-board.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-11-new-project.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-12-new-project-clone.png (local only)
- 2026-09-04 .factory/artifacts/F023-r2-phone-13-todo-session-brief.png (local only)
- 2026-09-04 .factory/artifacts/verify-F023-round2.md
- 2026-09-04 .factory/artifacts/verify-F023.md

## Checks

- 2026-09-04 green: node scripts/web-check.mjs (77/77 after 4e6e3a7), npm run check on 4199f39 by the blind verifier, exit 0
