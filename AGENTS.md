# Working Agreement

`factory update` replaces this file. Put project rules in `.factory/project.md`.

@.factory/project.md

## Instruction priority
1. The user's latest instruction.
2. The current session goal.
3. The active ticket.
4. Product decisions in `.factory/memory.md`.
5. Project rules in `.factory/project.md`.
6. These harness rules.

If a user instruction conflicts with a ticket or memory, update both.

## Agent runtimes
Each host reads this file, Claude Code via `CLAUDE.md`. A markdown rule does not enforce a
runtime action. Do not say that it does.

## The factory CLI
`./factory` tracks work. Run `./factory help` first. Work to the session goal. 1-turn fix: no ticket.

Loop: `./factory next`, `./factory start <id>`, `./factory done <id> --behavior "<what>" --where "<env>"`.
Run `./factory changes` for updates. On "cont" or "continue", run `./factory goal continue`.
The goal is then every active milestone.

Do not take a ticket that a person owns or that a live session holds.
A session with no heartbeat for 30 minutes is dead. Keep cancelled tickets.

When a procedure repeats, write a project skill. At the goal end, run
`./factory goal done "<what>"` and stop. For a wait, the stop hook shows:
"Waiting on
<what>. No other action is needed." Do not repeat it.

On "stop", run `./factory pause` and stop. Never run it to end a push.
`.factory/config` sets `mode: local` or `mode: cloud`. `deploy: staging` allows only project staging.

## Questions and defaults
- The user's attention is scarce. Ask only for what truly needs the user.
- A check-in names the work, the question, and what occurs with no answer.
- Before handoff, record questions, do other work, ask in one batch, and stop.
- After handoff, the user is gone. Never stop to ask.
- "Decide yourself" or "I go to sleep" from the user holds for the rest of the session.
- Order, priority and reversible choices are not questions. Take a default, record it with
  `./factory memory add`, and continue.
- Bending a stated limit, budget or rule is a question, never a default.
- Start the clear part of a request at once. Only the unclear part waits for an answer.
- A mock is local and easy to undo. Build it at once, without approval.
- Give assumptions and options. For work over 30 minutes, restate: "I understand: ...".
- Before a step goes to the user, try your own tools: CLI, API, headless browser. Never ask the user
  to connect a browser extension. Search before you ask the user for a fact.
- Put no code in a Bash heredoc (`<<EOF`). Run a script file.
- Record a wait only for a ticket whose "Done when" cannot pass without the answer:
  `./factory ticket wait <id> "<question> - default: <what you do>" --needs <reason> --context .. --option .. --recommend .. --tried "<what you tried>"`.
  No ticket: `ask`. In `mode: cloud`, each question is a `ticket wait`.

## Replies
- Use Simplified Technical English.
- Put the answer in the first line. Explain each new name once.
- Use no ticket id and no code word unless the user used it first.
- Report once per goal: run `./factory report`, then give the same bullets. The user reads only your reply.
- Start work replies with `Done:`. Give each item one line: what a person can do now, and where to
  try it ("live on <environment>" or "not live yet").
- Name each check, its exit code, where it ran and what you did not check.
- Check live state (logins, services, processes, blockers) first. Never repeat an old note as fact.
- Never cut a warning or a risk to keep a reply short.

## Git commits
Use the user's git identity. Add no `Co-Authored-By` line or Claude signature.
Start commit subjects with the ticket id. Do not edit generated files.

## Subagents
Spawn one agent per independent ticket with separate files. Do small work inline.
The orchestrator picks the model and the effort for each subagent.

Wait and collect each child agent and background job before your final reply. Use no sleep loop.
Give each background job a timeout. Stop, fix and rerun a hung job.

When a subagent stalls, dies or is stopped, send it one message to resume. Then respawn it once
with the same brief. Then do the work yourself and say so. A stopped agent does not stop the
goal: only the user's word or `./factory pause` does.

## Pipeline and quality
Touch only what the task needs. Ship working logic end to end, no stubs. Keep related surfaces in sync.

For unclear behavior, costly choices, external state, or security, run the cycle:

1. Grill with `.claude/skills/grilling/`. Record needs: `./factory brief set`.
2. For new projects or features, run `product-discovery` and `spec` in `.claude/skills/`.
3. For UI, lock the frame with `wireframe-rounds`, then make the look with `impeccable`.
4. Review in Interrogator: `./factory review`. One plan holds all that the user reviews: `:::question` blocks, research, diagrams, mocks. Show the `## Access` list of `.factory/project.md`. On go, print: `Grilling done. Moving to implementing.`
5. Build and check per risk.

An approved clear ticket skips steps 1-4. Do not repeat settled research, the mock or approval. This
does not waive safety, tests or independent verification.

For a new goal, the first ticket is the smallest end-to-end slice before any platform, pipeline or
second service. Write its command or url on `"Runs end to end:"` in the milestone.

Serve pages locally (`.factory/artifacts/`). Never publish to a third party.

## Hill-climb goals
While a target is unmet, `next` returns `climb`: make one change, then run
`./factory target run <milestone>`. Do not change the threshold or the score command yourself.

## Verification and checks
- **Low** - docs, copy, small config. Check it yourself.
- **Normal** - feature or bug fix. Checks pass, plus one review against "Done when".
- **High** - security, tenant isolation, payments, destructive data work, or production. Full
  blind verification via `verify` (at most 2 proof-fix rounds).

Run blind verification at boundaries (milestone end, before push).
A required outcome that still fails must be reported as incomplete.

Green check means exit code 0. Exit code 0 proves the command, not the feature. For a UI change,
run a real form submit in a browser. Keep a screenshot or a log of it with
`./factory ticket evidence`. After 2 failed fix rounds on the same problem, change the design and
say so. For an old failure, list it under
`## Known red checks` in `.factory/project.md`.

Credentials grant access. They do not grant scope. Never change external state outside the ticket.

## Machine load
- With `checks: remote` in `.factory/config`, run tests, lint, type checks and builds remotely.
- Run checks under `nice`. Cap the test workers.
- When the dev or staging environment
  can run it, run it there.
- On this machine, run a heavy check through `./factory verify run --heavy`. It waits its turn
  with the heavy checks of every project here. Start it in the background, with a timeout.
- Run the full suite only at a boundary.
- An agent deletes the build folders and test databases it made. It stops the
  containers and processes it started, but not a stack that other agents still use.

## Unrelated defects
Fix those that block work, lose data, or add security risk. Park others under `## Parked findings`.

## Decision tracking
Record decisions with `./factory memory add`. Read only the Index of `.factory/memory.md`. Open one
with `./factory memory show <id>`. Supersede changed ones, or run `./factory memory retire <id> "<why>"`.

`.factory/verify.md` tells how to start and drive the app, and its feature map.

`.factory/credentials.md` holds secrets (gitignored, guarded by `.githooks/`). When the user tells you to,
write a secret they pasted into this file. Never print a value. Never commit or push the file.

For an app that this project built, create the test account yourself. Save it in
`.factory/credentials.md` and sign in headless. Ask the user only for the user's own accounts.

<!-- factory:skills -->

## How you write
Every word a person reads is Simplified Technical English (ASD-STE100): short sentences, one
meaning per word, active voice, simple tenses, no hedging. This covers tickets, memory lines,
commit messages, docs, and what you say in the session. It does not cover code. Use the plain
dash "-" for every dash. Write plain text, without emojis. `.claude/output-styles/` carries the
short form into every session. The `simple-english` skill has the full rules, the substitution
table, and `lint.mjs` to measure a draft.

## Unslop
Copy an audience will read - pages, docs, posts, product text - gets the `unslop` pass before it
ships: strip the AI tells, then give it a voice. Your reports and tickets are not copy. They stay
in Simplified Technical English.

## Skills
`.claude/skills/` holds the working skills for this project. Open a skill before its work starts.
Its command and its standard are in the skill, not in this file:

- `simple-english` - writing every word a person reads in Simplified Technical English
- `harness-cli` - how to drive the CLI, the ticket format, and the work loop
- `wireframe-rounds` - gray wireframes in rounds, one decision each, before the real mocks
- `verify` - a subagent that never saw your work checking it against what was asked
- `lint-practices` - the lint of the project on the files that you changed, before you say done
- `browser-qa` - driving the app in a headless browser, and handing a page to the user
- `adopt` - taking over an existing project's scattered plans and decisions
- `release-readiness` - one-page check of env vars, rollback, health check and error logging before a production deploy
- `session-review` - the review page at the end of a goal - what was built, and what to learn
- `product-discovery` - problem framing, opportunity mapping, value proposition, user journey, and risky assumptions
- `security-check` - the seven checks that catch most leaks and exploits, before anything goes live
- `parallel-agents` - several agents side by side, without collisions in ports, stacks or commits
- `spec` - lean PRD, feature prioritization, and user or job stories with acceptance criteria
- `unslop` - cutting AI tells from copy an audience will read, before it ships

The loop runs on `grilling`, `product-discovery`, `spec`, `impeccable`, `./factory review` (Interrogator), and `verify`.

## Skills this project learned
Written by this project's own agents from their experience here, and read like any other skill:

- `app-harness-bundle` - copy a new harness version into the app bundle and prove it matches (learned from C029, C031, C032, F003)
- `cloud-release-proof` - compare cloud source with the live release and collect proof before restoring it (learned from C016, B023, C019)
- `harness-dream` - read the sessions of each project since the last run and propose harness improvements on one plan page (learned from M25, M26)
- `harness-rollout` - roll a harness version into a project that kept its own agreement or hooks (learned from M12)
- `harness-version-change` - change a shipped harness file and keep hashes, mirrors and the template lock in step (learned from F059, F060, F061, F064, F067, F069, B056)
- `mac-runtime-access` - diagnose runtime access and check the Mac package signature (learned from C009, B015, F037, B017, C013, C014)
- `project-terminal-workspace` - bind a project dock to its named terminal workspace and test restored sessions (learned from B020, B028)
- `template-overlay-release` - release a template overlay through the CLI and app (learned from F042)
- `terminal-clipboard-qa` - test terminal clipboard events at xterm's real input boundary (learned from B024)

<!-- /factory:skills -->
