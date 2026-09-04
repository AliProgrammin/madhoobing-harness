# Verify F023 round 2 - 2026-09-04T11:14:14Z

## Step 1: before setup
```
GET / -> 302 https://d2s1isbdxjbrjf.cloudfront.net/setup
GET /files/x/y -> 401 
GET /api/projects -> 302 https://d2s1isbdxjbrjf.cloudfront.net/setup
WS /ws no cookie -> 302
44.213.178.145:22 -> curl rc=28 code=000
44.213.178.145:80 -> curl rc=28 code=000
44.213.178.145:443 -> curl rc=28 code=000
44.213.178.145:7681 -> curl rc=28 code=000
44.213.178.145:8080 -> curl rc=28 code=000
```

Note: `/files/x/y` answers 401 while `/` and `/api/projects` and `/ws` answer 302 to `/setup`. Nothing on the VM IP answers on 22, 80, 443, 7681, 8080 (connect timeout after 8 s).

## Step 2: setup, sign in, desktop 1440x900
- Setup helper: `setup: 302 -> /`. Sign in at /login with the password lands on `/` (F023-r2-desk-01-login.png, F023-r2-desk-02-home.png).
- Home lists `factory-todo` and `madhoobing-harness`. Clicking a card expands it; `Open project` opens the project (F023-r2-desk-03-project-card.png, F023-r2-desk-04-board.png).
- Board: 4 columns, 6 done tickets F001-F006. Dock on the right shows HERDR with the `todo session` tab and the live Claude transcript.
- Files: `Harness` / `All files` toggle. `All files` shows plain/, server/, web/ etc. Opened memory.md as a rendered page with Preview/Edit (F023-r2-desk-05-files.png, F023-r2-desk-06-file-open.png, F023-r2-desk-06b-allfiles.png).
- Artifacts: 6 items (4 images, 2 md). Clicking F006-footer-version.png opens a lightbox "4 of 6" with an `Open elsewhere` button. Images load from `/files/<id>/.factory/artifacts/...` at 1280x720 (F023-r2-desk-07-artifacts.png, F023-r2-desk-08-artifact-open.png).
- Terminal: ctrl+b then c, Enter, opens tab `4`; `echo verify-F023-r2` printed `verify-F023-r2` on screen (F023-r2-desk-10-shell-tab.png). `pwd` in the shell gives /home/ubuntu/projects/factory-todo on branch todo-1-plain, inside the terminal only.
- First ctrl+b c attempt: the typed text became the tab name (`echo verify-F023-r2`) instead of a command. herdr's `c` waits for a name before it opens the shell. Weakness: no visible prompt for the name in the dock (F023-r2-desk-10a-after-ctrlb-c.png).
- The Files/Artifacts tab bar has an icon button titled `Reveal in Finder` on the cloud app. Clicking it does nothing visible. Weakness.
- Dock header shows the VM hostname `ubuntu@ip-172-31-8` (truncated), and in the shell tab the full hostname `ip-172-31-80-6`.
- Terminal right edge at 1440x900: the last column of text is cut ("Run twice", "proved the", "both") - the pane draws wider than the dock (F023-r2-desk-04-board.png).

## Step 3: phone 390x844
- Login, home, project board, Files (README.md open), Artifacts (lightbox open), New project dialog: `scrollWidth <= innerWidth` holds and innerWidth stays 390 on all of them. Screenshots F023-r2-phone-01 .. 08, 11, 12.
- No VM path (`/home/ubuntu`, `/Users/`, `/var/`, `/tmp/`...) in the page text outside the terminal, on the dashboard or inside the project on any tab. The only hostname shown is `ubuntu@ip-172-31-8` in the dock header chips.
- Terminal view: the `Terminal` tab button shows the dock full width; `Board` switches back. Text is readable (F023-r2-phone-09-terminal.png, F023-r2-phone-13-todo-session-brief.png).
- DEFECT (sideways scroll): on the Terminal view the dock header `.dock-head` holds one chip per pane and does not wrap. With 4 panes the last chip ends at x=483, `document.documentElement.scrollWidth` becomes 484 and the layout viewport grows to 484 while the visual viewport stays 390. Reproduced 5 of 5 fresh loads (F023-r2-phone-09e-terminal-fullpage.png is 968 px wide at 2x = 484 CSS px). The page can be panned sideways and the last chip is cut off. With one pane the header fits.
- Board tab strip: the `Browser` tab is clipped to `B` at 390 (its strip scrolls inside its own container, so no page-level overflow).

## Step 4: New project dialog
- Desktop and phone: `Add a project` with `Start something new` (Name, Harness, Extras) and `Clone a repository` (`GIT URL` field, placeholder https://github.com/you/repo.git, button `Clone it`). No folder picker opened (Playwright saw no filechooser), no VM path anywhere in the dialog. Cancelled without creating (F023-r2-desk-11, -12, -13, F023-r2-phone-11, -12).

## Step 5: Orbit ticket
- Created TODO-5 at 11:26:51Z. Orbit comment by the bridge at 11:27:36Z (45 s): "Picked up by the factory runner on ip-172-31-80-6, session todo."
- The brief appeared in the `todo session` tab: "Orbit ticket TODO-5: Verify F023 round 2: a favicon for the plain todo app ..." (F023-r2-desk-15-brief-in-terminal.png, phone F023-r2-phone-13-todo-session-brief.png). At 11:29:50Z the session showed "Envisioning (2m 20s)", so it began at about 11:27:30Z, well inside two minutes.
- My first watch missed the moment: ctrl+b 1 selects the plain shell tab `1`, not `todo session`; I clicked the tab label instead. So the screenshot shows the brief after ~3 minutes, not at the second it landed.
- The session filed B001 (path traversal in plain/server.js: `GET /../package.json` reads outside plain/public) and F007, and moved both to in-progress on the board. Board badge `Board 2` updated live.
- The dashboard still says `WORKING 0 of 2` and `factory-todo Idle`, and the dock footer says `Idle`, while the session is visibly building (F023-r2-desk-17-home-while-working.png).

## Step 6: Mac `npm run check` on commit 4199f39
- exit=0. build ok; e2e 25/25; herdr 4/4; create-check all `ok` (no summary line printed); dock 14/14; lavish 15/15; overlay 11/11; notes (handy) 10/10; skills 23/23; review 13/13; update 33/33; evidence 16/16; web 77/77. Log: scratchpad/f023-r2-check.log.

## Other findings
- `Reveal` button on the project card (home) and the `Reveal in Finder` icon button in the project tab bar exist on the cloud app. Clicking either does nothing: no request, no change. Dead desktop-only controls on the web.
- herdr `ctrl+b c` waits for a tab name before it opens the shell, with no visible prompt in the dock; typed text becomes the tab name. The stray tab `echo verify-F023-r2` and tab `4` remain in the todo session.
- Terminal right edge at 1440x900: the last 1-2 columns are cut ("turned up", "Let", "write it" in F023-r2-desk-15). The xterm is 77 cols but the dock draws it a little wider than its box.
- The dock header shows the hostname as `ubuntu@ip-172-31-8` (truncated). The Orbit comment carries the full hostname `ip-172-31-80-6`.
- `/files/x/y` answers 401 with no session while every other path answers 302 to /setup or /login.
- The session's grilling found a real path traversal in the todo app's static server (not the Harness). It filed B001 for it.

## Step 7: reset
- `reset-password.sh` printed `reset: new token yes`. `GET /` now answers 302 to /setup.
