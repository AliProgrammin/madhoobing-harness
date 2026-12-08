# Verify

How to start this product and use it as a user, and what each feature does. A checker that never
saw the code reads this file. Write commands, urls and account names. A password goes in
`credentials.md` beside this file.

## Recipe

A recipe counts only after one real run from zero. Save the commands that started and drove the
first working slice, then correct them each time a run fails.

- Start from zero: <the commands that install and start it on a clean checkout>
- Health check: <the command or url that answers when it is up>
- Drive: <how a user uses it: a url and an account, or a command and its input>
- Proof: <what a user sees when it works: the page, the output line, the file>
- Stop and clean up: <the commands that stop it and remove what it made>

## Feature map

One entry for each feature a user sees, from the view of the user. No implementation detail.
When a user-facing ticket is done, add or correct its entry.

### <feature> (<ticket ids>)
- Get to it: <where a user finds it>
- Use it: <the steps a user takes>
- Traps: <what goes wrong, and what a user sees then>

### A switch says where pages open (F109)
- Get to it: the top bar of the desktop app, between the theme button and the skills button. The installed app has it since 2026-11-18.
- Use it: click the switch. The globe icon means the Harness browser. The box with an arrow means your default browser. The tooltip says the same. Check: `node scripts/browser-switch-check.mjs` in `madhoobing-harness-ui`, after `npx electron-vite build`.
- Traps: the address bar of the Browser tab always loads in the app. The web build has no switch. An address that is not http, https or file stays in the app.

### Each report starts with what was finished (C041)
- Get to it: `./factory report "<asked>" "<bullet>"` in a project with harness version 54.
- Use it: the output lists each ticket that reached done since the last report. The reply of the agent starts with `Done:` and one line for each.
- Traps: the first report of a project has no list. The desk of version 52 and 53 is removed.

### Each question card has Yes, No and Not yet, and the answer changes the board (F128)
- Get to it: the question page of a project with the next harness version: `./factory questions --open`.
- Use it: a card for one action has Yes, No and Not yet, each with what occurs. A card with choices has the choices and Not yet. Yes continues the ticket. No cancels a ticket with no work, and `next` tells the agent to finish a started ticket without the step. Not yet parks the ticket: `./factory status` lists it, and `./factory ticket unpark <id>` brings the card back.
- Traps: an agent that asks with no `--yes` and no `--option` is refused. A card from an older version shows its default and Not yet only, with no mark.

### Each question card has context, real choices and a recommendation (F152)
- Get to it: `./factory questions --open` in a project with harness version 97.
- Use it: the headline of a card is the question. Under it: About, Why this needs you, What is going on, What I tried, If you do not answer, and Why I recommend. The recommended choice has a tag and an Accept recommended button.
- Traps: ask and ticket wait refuse a question with no `--context` of 12 words or more, with no `--recommend "<label> - <why>"`, or with more than 35 words. A yes-no, money, no-undo or limit card never answers itself: it stays open until the user answers.

### A person who is "not yet" causes no question (F129)
- Get to it: `## People` in `.factory/project.md`, and `./factory people`.
- Use it: `./factory people set "Beyon IT" "the domains" --state not-yet`. A wait that names Beyon IT with `--blocker` parks at once, with no card. Cards with the same blocker share one group card on the question page: Not yet for all, No for all, or one by one.
- Traps: a blocker with the state no refuses the wait. A group answer writes the state of the blocker in `## People`.

### One question page with the waiting plan first, and one chip (F130)
- Get to it: while `./factory review <plan>` waits, run `./factory questions --open`, or press the question chip of the project on the dashboard (source build).
- Use it: the page starts with the text of `## About this project` of `.factory/project.md`, then "Plan to review: <title>" and the plan as it is, then "Questions from the build" and the cards. One send gives the plan answers and the notes on its lines to the waiting `factory review`, and the card answers to their tickets. The chip says "A plan and N questions". `./factory status --json` has `questions.plan`.
- Traps: with no answer and no note on the plan part, no plan review file is written and the plan still waits. A plan in HTML is not on the page. The app keeps the separate plan chip for a project with an older CLI.

### The dashboard shows parked tickets (F131)
- Get to it: the project card on the dashboard (source build), when the user said Not yet to a card.
- Use it: the chip "N parked" opens a list with the title, the question, the blocker and the date of each one. "Open again" runs `ticket unpark <id>` (or `ask --unpark <n>`) through the CLI of the project, and the card reloads.
- Traps: a project with an older CLI has no `parked` list and shows no chip.

### A short ticket, the proof, the 3 lines, Later, and a stopped session (F139)
- Get to it: the dashboard and the Board tab of a project (source build), with a CLI that has the fields of milestone M27.
- Use it: a click on a ticket opens its short form: For whom and why, How to try it, Done when, and Proof. An image shows and a video plays inside the ticket. Commits, hand-off notes and checks fold under "Details". "Ask for a screenshot" and "Ask for a video" run `ticket proof <id> screenshot|video`. The project card starts with 3 lines: finished or not with "N of M lines work", the first address (a click opens it in the app browser), and what is left. "Login expired: <name>" is a chip. The board has a Later column before To do: "Do it now" runs `ticket now <id>`, and a parked ticket has "Open again". "Stopped by an error - N min" is a chip with "Continue", which types `continue` into the agent pane of the project that waits at its prompt. One macOS banner comes for each stop.
- Traps: with an older CLI the ticket reads from its file (the goal shows when "For whom and why" is absent), the card has no 3 lines, and the Later column is empty. Continue refuses when no agent pane waits, or when more than one waits. Screenshots: `madhoobing-harness-ui/.factory/artifacts/F139/`, made with stubbed data.

### The Review tab opens the real question page (B085)
- Get to it: the Review tab of a project, the entry of `.factory/plans/questions.md`.
- Use it: a click on the entry runs `questions --open` and opens the real page in Interrogator, as the chip does. The tab never draws that file. A normal plan with `:::question` cards keeps its answer pickers and shows no fence line.
- Traps: when Interrogator does not start, the tab shows "Open the question page" to try again.

### The app tells the agent that the user sent a page (F140)
- Get to it: any project open in the app, when the CLI writes `.factory/state/answered.json`.
- Use it: 15 seconds after the change, when the project has exactly one agent pane and it waits at its prompt, the app types `The user sent the page "<title>". Read the answers and continue.` and enter, one time for each `at`. When that agent works, it does nothing. In each other case the card shows "Your answers are in - the agent did not continue" with "Tell the agent".
- Traps: herdr gives no session id, so the app does not check that the pane runs the session that the file names. An answer older than 30 minutes does nothing.

### Needs you counts only what waits on you (B075)
- Get to it: the Needs you list of the app, in the source build. The installed app does not have it yet.
- Use it: a recorded question shows as a row with its default. A ticket in review shows only in a project with review gates on.
- Traps: a project with an old harness shows no question rows.

### A ticket that an owner can read cold (F132)
- Get to it: `./factory ticket new "<title>"`, then `./factory show <id> --short`.
- Use it: write "## For whom and why" and "## How to try it" over the guide text. The move to in-review or done refuses a new ticket with guide text, an empty "How to try it" or a lost proof file, and says what to write.
- Traps: a ticket with no `made:` line is old: it moves with a warning. The test suite sets FACTORY_TICKET_CHECK=off for its fixtures; a move that the check would refuse then prints a warning, writes a check-off line in the changes log and the report, and counts in `status --json` checksOff.

### A screenshot or a video when the user asks (F133)
- Get to it: `./factory ticket proof <id> screenshot|video|none`, or `./factory goal proof ...` after the proof question of grilling.
- Use it: record the file with the steps of "How to try it" (browser-qa), name it with the id under `.factory/artifacts/`. The move to done refuses the ticket until the file is on the disk.
- Traps: a ticket with no screen needs the line "No screen: <why>". A screenshot request needs an image, a video request a video. The first bytes decide, the file must be inside the project, and a file that git ignores counts in any checkout of the repository.

### Where are we, and logins that expired (F134)
- Get to it: `./factory status`, `./factory report`, `./factory access check`.
- Use it: the first 3 lines say finished or not, where to open it (`## Where to open it` of `.factory/project.md`), and what is left with each expired login. `status --json` has `where` and `access`.
- Traps: a login with no `check:` command stays unknown. The check keeps and prints no output.

### The milestone check (F135)
- Get to it: `./factory milestone check <id>`.
- Use it: it runs the command after `- Tests:` in `.factory/project.md` and lists the brief lines of the milestone with no done ticket or no proof. `milestone fold` waits until it passes.
- Traps: a milestone with `made:` or an id above `checks-from:` in `.factory/config` holds fold and goal done; an older one gives a warning line. A passed check goes stale when a ticket joins or moves, or a product commit lands. In the known mode the check needs `--reviewed "<text>"`. With no test command, a new milestone fails until the rules have one or `--no-tests "<why>"` records the reason. A run past `--limit` says timed out.

### The known mode and the budget of a scope (F136)
- Get to it: `./factory goal mode known`, `./factory milestone budget <id> 4h`.
- Use it: next says that a normal-risk ticket needs its green checks only; the milestone check holds the one review and asks what code can go (`--answer`). Past the budget, next says to record the rest with ticket later.
- Traps: goal done clears the mode. The clock starts at the first ticket in progress.

### Later, and a session that stopped by an error (F137, F138)
- Get to it: `./factory ticket later <id> "<why>"`, `./factory ticket now <id>`, `./factory status --json` (`later`, `stalled`).
- Use it: next skips Later work. A session with a ticket in progress, no heartbeat for 10 minutes and no allowed stop shows in `stalled` with its host.
- Traps: the host is unknown for a session that moved its ticket with only FACTORY_SESSION set.

### The agent continues when the user sends a page (F140)
- Get to it: `./factory review <plan>` or `./factory questions --open`, started as a background job of the host.
- Use it: on send, the last line is "The user sent the page. Read the answers above and continue.", and `.factory/state/answered.json` gets { at, kind, title, file, session }.
- Traps: with --json the line is not printed. A closed page with no answer writes nothing.

### A ticket in review is work for an agent (F141)
- Get to it: `./factory ticket move <id> in-review [--waits proof|user|ticket]`, `./factory ticket review <id> ...`, `./factory next`.
- Use it: a proof ticket comes first in next, the oldest first, and holds the stop. `--cannot "<why>"` holds for 24 hours. The 3 lines show the count and the oldest age.
- Traps: the move records proof when --waits is not given. A reason that names a login is refused: wait on the login.

### One card for an expired login (F142)
- Get to it: `./factory ticket wait <id> --login "<name>"`, then `./factory questions`.
- Use it: one card for each expired login with its tickets and the renew command. "I renewed it - check again" frees the tickets when the check passes. next and status check every 30 minutes.
- Traps: the login needs a `check:` command in `## Access`. No banner comes at once.

### Milestones in work and the brief link (F143)
- Get to it: `milestones-in-work:` in `.factory/config`, `ticket new --serves`, `brief set`.
- Use it: next opens no new milestone while the limit is reached and says so; `--breaks-live` bugs are free of it. With a brief, a new ticket needs `--serves` or `--serves outside --why`.
- Traps: a catch-all line of the brief gets a warning, not a refusal.

### A memory with 2 shelves (F144)
- Get to it: `./factory memory archive|restore|find`, `memory list --archive`, `start <id>`.
- Use it: `archive --auto` moves records with an undo list in `.factory/artifacts/`. start prints the entries that fit the ticket and the count of rules.
- Traps: a rule, a preference, a correction, a pointer, or a line about money, security, credentials or the user never moves by --auto.

### Where the user sees a plan (F141)
- Get to it: `./factory review --list`, and the session-start text of `.factory/hooks/context-recovery.mjs`.
- Use it: the plans that wait or changed in 24 hours, with the review address, and the 3 lines of status. No page opens.
- Traps: the session-start text reaches Claude Code only; other hosts read the harness-cli skill.

### Release guardrails and fail-closed app install (F145)
- Get to it: `cd madhoob-harness && nice npm run test:guards`, `node madhoob-harness/scripts/release.mjs --check-guards`, and `node scripts/build-install-app.mjs`.
- Use it: `test:guards` runs the 128-case board matrix and 20 seeded random boards against the stop hook and board lock. `release.mjs` prints a guard-change notice whenever stop hooks, question gates, or memory sorting changed. `build-install-app.mjs` builds and checks the app first and installs to `/Applications/Harness.app` only when every step exits 0.
- Traps: `build-install-app.mjs` requires explicit user go-ahead before replacing `/Applications/Harness.app`; use `--dry-run` or `--target <temp>` for safe checks.

### Single-process Stop hook (F146)
- Get to it: `.claude/settings.json` and `.factory/hooks/stop-runner.mjs`.
- Use it: Claude Code runs one Stop hook (`stop-runner.mjs`) that parses stdin once and executes stop decision, board commit, and verify reminder together. Direct `verify-reminder.mjs --push` stays unchanged.
- Traps: `StopFailure` still points to `claude.mjs`; `cursor_version` payloads exit silently.

### Lean default skills pack (F147)
- Get to it: `factory create` and `./factory skills list`.
- Use it: new projects install 8 core skills (`grilling`, `impeccable`, `lint-practices`, `product-discovery`, `release-readiness`, `session-review`, `spec`, `verify`) instead of 17. `install-anti-slop` and `migrate-oxlint-config` remain opt-in via `--with` or `skills enable`. `factory update` retires unmodified copies of the 10 old PM skills cleanly.
- Traps: user-edited copies of retired skills are preserved and reported as `kept-yours`.

### Architecture plan gate and release-readiness check (F148)
- Get to it: `.claude/skills/grilling/SKILL.md` and `.claude/skills/release-readiness/SKILL.md`.
- Use it: new projects and major architecture changes include a 1-page `## Architecture` block in the Interrogator plan; high-risk or production deploys run the 1-page `release-readiness` checklist.
- Traps: both are skipped for ordinary features and small bug fixes.

### OpenCode and Codex guard and compaction parity (F149)
- Get to it: `.factory/hooks/guard-engine.mjs`, `.factory/hooks/recovery-engine.mjs`, `.opencode/plugins/keep-going.js`, and `.codex/hooks.json`.
- Use it: OpenCode enforces command guards on `tool.execute.before` and injects board recovery on `experimental.session.compacting`. Codex wires `PreToolUse` (`codex-guard.mjs`) and `SessionStart` (`codex-recovery.mjs`) alongside `Stop`.
- Traps: Codex hooks require `/hooks` trust after any script edit; Cursor remains Stop-hook only.

### Paired 4-task benchmark runner and report (F151)
- Get to it: `madhoob-harness/scripts/benchmark.mjs` and `madhoob-harness/docs/benchmark-results.md`.
- Use it: run `node madhoob-harness/scripts/benchmark.mjs --dry-run` to validate the 4 hidden evaluators fail on baseline, or `--runner codex|opencode|claude --out <path>` to execute matched plain-vs-harness runs on isolated temp checkouts.
- Traps: `--runner claude` requires an active Claude Code OAuth session; `--runner codex` uses `-C <tmp> -s workspace-write --dangerously-bypass-hook-trust --ephemeral` so hooks execute safely inside temp directories only.
