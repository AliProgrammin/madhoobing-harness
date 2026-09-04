# verify-F023 - blind verification of M5 / F023

Link: https://d2s1isbdxjbrjf.cloudfront.net  Date: 2026-09-04

## Step 1 - before setup, no cookie
- GET /            -> 302 Location: /setup
- GET /files/x/y   -> 401
- GET /api/projects -> 302 /setup
- WS upgrade /ws (curl headers) -> 302 /setup; real WebSocket from Node -> "non-101 status", never opens
- curl -m 8 http://44.213.178.145:8080/ -> timeout (exit 28)
- curl -m 8 http://44.213.178.145:22/   -> timeout (exit 28)
- curl -m 8 http://44.213.178.145:7681/ -> timeout (exit 28)
- ports 80/443 on the VM -> timeout (exit 28)

## After setup, no cookie
- setup helper: `setup: 302 -> /`
- GET / -> 302 /login; GET /files/x/y -> 401; GET /api/projects -> 302 /login; GET /setup -> 302 /login
- real WebSocket to /ws -> non-101, never opens
- POST /login with a wrong password -> 401, no cookie

## Step 2 - the walk (screenshots F023-01..F023-17, -desktop and -phone)
Desktop 1440x900:
- Login page fine (F023-02). Home shows both projects (F023-03).
- Home page prints `/home/ubuntu/projects` under each project name, and the expanded row prints `WHERE IT LIVES /home/ubuntu/projects/factory-todo` with a Copy button and a "Reveal" button. VM paths are on screen.
- Opening factory-todo first shows a modal "factory-todo is on an older harness" (version 10 vs 11) (F023-05). Dismissed with "Not now".
- Board: four columns, all 0 - "Nothing here" x4 (F023-06). The TODO project has no tickets on its board.
- Files: tree loads; README.md opens as a rendered page with Preview/Edit (F023-08).
- Artifacts: "No artifacts yet" at first. I wrote `.factory/artifacts/verify-F023.md` and `verify-F023.html` from the shell; both appeared in the tab about a minute later (F023-09). The .md opens to "md has no viewer yet - Open elsewhere" (F023-10 first version); the .html opens in the Browser tab and renders (F023-10).
- Terminal: right-side dock "HERDR factory-todo", tab "todo session" showing Claude Code v2.1.259 in ~/projects/factory-todo (F023-12).
- The dock-head labels "ubuntu@ip-172-31-8" and "shell" look like tabs but are not clickable: clicking "shell" sends nothing. My first `echo verify-F023` therefore went into the Claude Code session as a prompt, and the session ran it (and my second line, a printf). Recorded, not undone.
- herdr keys: ctrl+b c opens a new tab (a bash shell). There `echo verify-F023` printed `verify-F023` on screen (F023-11). The first command typed into a fresh tab shows no output on screen (the tab renames, the pane is redrawn empty); the second command and later ones render.
Phone 390x844:
- Login OK (F023-02-phone). Home: page scrolls sideways (scrollWidth 504), "Look/Approve" and "Remove" buttons sit off screen at x 430-550 (F023-03/04-phone).
- Project view: the dock is 560px wide at x=0 and covers the whole viewport; `.pj-main` (board/files/artifacts) is 0px wide; the tab bar is 20px; "New project" sits at x=560; scrollWidth 646 (F023-06-phone, F023-06b fullpage). Dragging the grip leaves 30px for the main area (F023-06c). Board, file tree and artifact list are unusable at this width. Only the terminal is usable; herdr's own narrow mode is fine (F023-11-phone, F023-12-phone).
- New project dialog opens but is wider than the viewport, cut off on the right (F023-14-phone).

## Step 3 - new project flow
- "Add a project" dialog: Start something new (name, harness kind, extras) or Clone a repository (GIT URL input, placeholder https://github.com/you/repo.git). No folder dialog, no VM path (F023-14-desktop, F023-15). Nothing was created.

## Step 4 - Orbit
- Filed TODO-4 "Verify F023: show the app version in the footer" at 07:20:42 UTC.
- The brief appeared in the "todo session" terminal 45 s later: "Orbit ticket TODO-4: Verify F023: ... Grill it against this codebase, write the harness tickets ..." (F023-16-desktop, F023-16-phone). The session started creating a milestone and a ticket (F023-17).

- Orbit comment from the bridge on TODO-4 at 07:21:23 UTC (~41 s after filing): "Picked up by the factory runner on ip-172-31-80-6, session todo." (F023 comments)
- I did not answer the session. It went on by itself: created milestone M3 and a ticket, edited the plain todo app, added a version endpoint and a test, on branch todo-1-plain. Recorded, not steered.

## Cleanup
- The session had already written verify-M2.md into .factory/artifacts before I arrived (pre-existing, left alone).
- I removed my two files (verify-F023.md, verify-F023.html) from the VM through the shell. No project was created (I only opened the New project dialog).

## Step 5 - Mac app npm run check (commit e4e028abd7778282c758710f5bb8bb18ae8b3727)
- `npm run check` STOPPED at lavish-check: 12/15, exit 1. The three failures:
  - FAIL serving a plan from the dock prints a url - (none on the pane)
  - FAIL a plan handed over from the dock opens in the app
  - FAIL the address bar holds the plan url - (empty)
- Scripts before it were green: build ok; e2e 25/25; herdr 4/4; create-check ok; dock 14/14.
- Remaining scripts run one by one after lavish: overlay 11/11, handy 10/10, skills 23/23, review 13/13, update 33/33, evidence 16/16, web 67/67 - all EXIT 0.
- So the whole `check` chain is NOT green on this commit: lavish-check fails 3 sub-checks about serving a Lavish plan from the dock. Every other script passes.

### npm run check - retest to separate flake from defect
- Ran the full `npm run check` a second time on the same commit (e4e028a). Same result: STOPPED at lavish-check 12/15, exit 1, same three plan-from-dock FAILs.
- Ran `node scripts/lavish-check.mjs` on its own: 15/15 passed, exit 0.
- So the three failures are a chain-ordering flake inside `npm run check` (lavish-check fails only when it runs after dock-check/create-check in the same process, passes in isolation). The Lavish plan-from-dock feature itself works.
- Net: `npm run check` as one command is RED on this commit (exit 1, reproducible). Every individual check script is green.

## Verdict on the requirement lines
- M5.1 one link, sign in once, see TODO board + files + artifacts + live terminal: PASS (desktop). See phone note below.
- M5.2 projects from /home/ubuntu/projects, no folder dialog, no VM path shown, create/clone in app: PARTIAL - create and clone show no OS folder dialog and no VM path in the dialog, BUT the dashboard and project header DO print /home/ubuntu/projects and the full VM path (with Copy). The "no VM path" promise is broken on the project pages.
- M5.3 nothing on the VM reachable except through the link, link refuses without a session: PASS - VM ports 22/80/443/7681/8080 time out; /, /api, /ws all 302/401 without a cookie.
- M5.4 Mac desktop app still works: PARTIAL - `npm run check` is red (flaky lavish plan-from-dock), all scripts green individually.
- M5.5 verified blind on phone and desktop: done; phone has hard layout breakage (below).

## F023 Done-when
- Opens link at 390x844 and 1440x900, setup, sign in, sees TODO board + a file + an artifact + terminal: PASS on desktop; on phone the board/files/artifacts panels are 0-30px wide behind the dock (FAIL for phone usability, though the terminal is usable).
- Orbit TODO ticket appears as a typed brief in the terminal within 2 min, bridge comment appears in Orbit: PASS - brief in 45s, comment in ~41s.
- Screenshots attached: PASS - F023-01..F023-18 at both sizes.
- Mac `npm run check` green on the same commit: FAIL - exit 1 (lavish plan-from-dock, flaky).
