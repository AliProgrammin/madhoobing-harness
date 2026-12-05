# Blind verify - M29

Goal: a faster, cleaner, better-guarded harness with OpenCode and Codex parity, Architecture and
Release checks, and paired benchmark proof.

Checked on 2026-12-05, on this Mac, against the working tree (not committed). I did not read
tickets, plans, git diffs or log messages. Fresh projects came from
`node madhoob-harness/bin/factory.mjs init <scratch dir>`, and I deleted them after. Scripts I used
are in `/private/tmp/claude-501/s/298581445728/scratchpad/`.

Not checked: the full `npm test` (told to skip), a real Claude Code, Codex or OpenCode session
(I fed each entry point real payloads by hand), the real app build and install to
/Applications, and the Codex hook trust flow.

## Verdicts

| Line | Verdict |
|---|---|
| A1 release.mjs guard notice and `--check-guards` | PASS |
| A2 guard-matrix test, 128 + 20 cases, `npm run test:guards` | PARTIAL |
| A3 build-install-app is fail-closed, with unit tests | PARTIAL |
| B1 one Stop entry point in settings.json | PASS |
| B2 stop-runner parses once and merges outputs safely | PASS |
| B3 `verify-reminder.mjs --push` still works | PASS |
| C1 10 PM skills become product-discovery and spec | PASS |
| C2 niche skills move to opt-in overlays, retired on update | FAIL |
| C3 default skills folder holds about 14 to 16 core skills | FAIL |
| D1 grilling has a 1-page Architecture template | PASS |
| D2 release-readiness 1-page checklist | PASS |
| D3 AGENTS.md byte limit, lint, release-readiness wording | PASS |
| E1 guard-engine and recovery-engine shared by Claude Code | PASS |
| E2 OpenCode plugin guards and recovers | PASS (one gap) |
| E3 Codex hooks.json wiring and README host limits | PASS |
| E4 dangerous command refused through all 3 hosts | PASS |
| F CLI modules, no 09b..09h, under 1,500 lines, build check | PASS |
| Clean-start journey | PASS with friction |
| Milestone goal: paired benchmark proof | FAIL (not a Done-when line, but in the goal) |

## A. Release guardrails

### A1 - PASS
- `node madhoob-harness/scripts/release.mjs --check-guards` exit 0. It lists 17 guard files
  (hooks, settings.json, codex hooks.json, OpenCode plugin, `src/09-memory-targets.mjs`,
  `src/11-questions.mjs`, `src/13-review-login-attention.mjs`) and prints
  "guard change: an independent check must pass before the roll-out" and
  "run: cd madhoob-harness && nice npm run test:guards".
- A full `release <version>` prints the same notice (read in source, lines 312-316). It does not run.
- Note: the flag always exits 0. It is a notice, not a gate. The pattern names a `board-guard`
  module that does not exist. It also lists `src/09g-memory-shelves.mjs`, a file that is gone now.

### A2 - PARTIAL
- `cd madhoob-harness && nice timeout 300 npm run test:guards`: exit 0, 4 tests pass, 22.4 s.
- The 128 cases are 7 board bits (free todo, own in-progress, review proof, review user, question
  wait, login wait, pause). The 20 boards use a fixed seed (20261205).
- Gaps against the line:
  - The cases call the engine `decide()` in the test process. They do not run the Stop hook entry
    point (`stop-runner.mjs` or `claude.mjs`) with stdin, and no case tests the board lock.
  - The time limit for `decide()` is an assert after the call (`elapsed < 2500`). A real hang
    inside `decide()` stalls the suite. It does not fail one case. Only the `next` calls have a
    real spawn timeout (4 s).

### A3 - PARTIAL
- `node scripts/build-install-app.mjs --dry-run --target <scratch>/Harness.app`: exit 0. Steps:
  `sync:harness`, `typecheck`, `test` (vitest), `dist` (build, package, signing-check,
  packaged-check), then install only if all exit 0.
- My real run of `runBuildAndInstall` with the real copy into a scratch target:
  - a failing step: `{"ok":false,"failedStep":"bad"}`, the old app stayed ("old"), the later step did not run.
  - no built app: `failedStep":"locate-built-app"`, the old app stayed.
  - all green: installed, marker "new", no staging or backup folder left.
- Unit test: one test in `madhoob-harness/test/guard-matrix.test.mjs` (dry run, fail, pass). It passes.
- Gap: the script does not run the UI's own `npm run check` (the e2e and feature checks:
  `e2e.mjs`, `herdr-check.mjs`, `browser-switch-check.mjs` and 16 more). If "its check command"
  means `npm run check`, an app that fails those checks still installs.
- Small trap: `--target` with no value falls back to /Applications/Harness.app with no message.

## B. Single Stop hook

### B1 - PASS
- `templates/basic/.claude/settings.json` Stop has one entry: `stop-runner.mjs`, timeout 60.
  StopFailure (rate_limit) still runs `claude.mjs`.
- A fresh init project and this repo both have only `stop-runner.mjs` on Stop.
- Update path: I put the 3 old Stop entries (claude, board-commit, verify-reminder) into a fresh
  project and ran `factory.mjs update`. Result: one `stop-runner.mjs` entry.

### B2 - PASS
Real stdin to `stop-runner.mjs` in a fresh project (script `stop.mjs`, `stop2.mjs`), each exit 0:
- not JSON: no output, 27 ms. `{}`: no output.
- fresh project, no work: no output (stop allowed).
- ticket in progress, transcript ran `./factory next`: `{"decision":"block","reason":"The board still has unblocked work: F001 ..."}`.
- same ticket waits on the user: `{"systemMessage":"Waiting on your answers: 1 question on the question page. No other action is needed."}`.
- subagent payload (`agent_id`) and Cursor payload (`cursor_version`): no output.
- StopFailure with a limit line: no output; the ticket got a Hand-off note "hit its usage limit"
  and was freed.
- board auto-commit ran in the same call: the board files were committed ("board: F001 new"), and
  `git status` was clean.
- merge: after the board ran empty, one call gave
  `{"decision":"block","reason":"You finished 1 task(s) ...","hookSpecificOutput":{"hookEventName":"Stop","additionalContext":"The board has no open work left. ... Verify that pile now ..."}}`.
  Valid JSON, push kept, the reminder added. The next stop gave no output (reminder once per boundary).
- Time: 30-220 ms with no work, 0.5-1.1 s with tickets.

### B3 - PASS
- `node .factory/hooks/verify-reminder.mjs --push`: exit 0, stdout empty, the note on stderr.
- A real `git push` to a local bare remote ran `.githooks/pre-push` and printed the same note.
  The push went through.

## C. Lean skills

### C1 - PASS
- The 10 PM skill folders are not in `templates/basic/.claude/skills/`. `product-discovery`
  (OST, value proposition, journey, risky assumptions) and `spec` (PRD, prioritize, stories)
  are there and install at init.
- Update path: I copied the 10 old skills (from 5 commits back) into a fresh project, changed
  `job-stories`, and ran `./factory update`. 9 were removed with "consolidated into ...". The
  changed one stayed: "kept as yours: .claude/skills/job-stories".

### C2 - FAIL
- `database-migrations`, `install-anti-slop` and `migrate-oxlint-config` are still in
  `madhoob-harness/templates/basic/.claude/skills/`. There is no overlay folder for them
  (`templates/` holds only `basic` and `marketing`).
- They are opt-in already (`factory skills` shows them "off optional"), but that was true before.
- They are not in the retired list, so update does not remove them from a project.

### C3 - FAIL
- `ls templates/basic/.claude/skills` gives 22 folders, not 14 to 16.
- A fresh init installs 9: adopt, grilling, impeccable, lint-practices, product-discovery,
  release-readiness, session-review, spec, verify. 13 are optional and off.
- Neither count is 14 to 16. If the line means "on by default", it is 9.

## D. Architecture and release-readiness

### D1 - PASS
- `templates/basic/.claude/skills/grilling/SKILL.md` line 65: "Add a 1-page `## Architecture`
  section ..." with 5 items: data model and storage, auth/roles/tenant boundaries, API and event
  contracts, failure modes and recovery, scale/latency/cost limits.

### D2 - PASS
- `templates/basic/.claude/skills/release-readiness/SKILL.md`, 41 lines: env vars and secrets,
  migration and rollback, health and smoke check, error logging and alerts, and a one-line report
  per check. It says to use it only for a production deploy or a high-risk release.
- simple-english lint on it: exit 0.

### D3 - PASS
- `wc -c templates/basic/AGENTS.md`: 7,995 bytes. The tests set 8,000. Only 5 bytes are left.
- `node templates/basic/.claude/skills/simple-english/lint.mjs templates/basic/AGENTS.md`: exit 0.
- The fixed text of AGENTS.md does not name release-readiness. The skills list of a fresh
  project names it as "... before a production deploy".

## E. Host parity

### E1 - PASS
- `guard-engine.mjs` (601 lines) and `recovery-engine.mjs` (307 lines) are in
  `templates/basic/.factory/hooks/`. `cloud-guard.mjs` (Claude) and `context-recovery.mjs`
  (Claude) are thin adapters over them.
- Recovery: Claude and Codex give the same 1,311 bytes for a compact payload; OpenCode pushes the
  same text into the compaction context.
- I could not diff against the old behavior (no diffs allowed). The guard suite and my runs agree.

### E2 - PASS, one gap
- The plugin exports `tool.execute.before`, `experimental.session.compacting` and `event`.
- `tool.execute.before` throws with the engine reason on a refused command (see E4).
- Gap: OpenCode gets recovery only on compaction. Claude and Codex also get the page rules and
  board at session start. OpenCode has no `session.created` handler.

### E3 - PASS
- `templates/basic/.codex/hooks.json`: PreToolUse (Bash) to `codex-guard.mjs`, SessionStart to
  `codex-recovery.mjs`, Stop to `codex.mjs`. Each finds the project root by walking up.
- Root `README.md` "Claude Code, Codex, OpenCode and Cursor" says the single-process Stop
  (board auto-commit, verify reminder) is Claude Code only, Codex hooks need `/hooks` trust,
  OpenCode needs the app or `opencode serve`, and Cursor gets only the stop decision.
- Note: the host table is in the root README, not `madhoob-harness/README.md`, which names no host.
- Note: Codex PreToolUse matches only `Bash`. Codex file edits do not keep the session heartbeat.

### E4 - PASS
Script `hosts.mjs`, real payloads to the Claude hook, the Codex command from hooks.json through
`sh -c`, and the loaded OpenCode plugin:

| Command | Mode | Claude | Codex | OpenCode |
|---|---|---|---|---|
| `rm -rf $HOME/x` | cloud | deny ("rm -rf outside the project") | block | throws, refused |
| `pkill -f node` | local and cloud | deny | block | refused |
| `rm -rf ./build` | cloud | allowed | allowed | allowed |
| `ls -la` | both | allowed | allowed | allowed |

- Each refusal in cloud mode wrote a line to `.factory/state/outbox.jsonl`.
- In local mode `rm -rf $HOME/x` is allowed by design until the handoff line. A user who expects
  a local guard on it gets none.

## F. CLI modules - PASS
- `node madhoob-harness/scripts/build-cli.mjs --check`: "build-cli check: ok (16 modules, max 1457 lines)", exit 0.
- `ls madhoob-harness/src`: 16 files `01-core-constants` to `16-cli-dispatch`, no `09b`..`09h`.
- `node madhoob-harness/scripts/release.mjs --check`: "release check: ok", exit 0.
- Largest module: `11-questions.mjs`, 1,457 lines.

## Clean-start journey - PASS with friction
In a fresh project: `./factory help` exit 0, `./factory next` exit 0 ("plan, No tickets yet"),
`./factory ticket new "Show a greeting on the home page"` exit 0, `./factory start F001` exit 0,
`./factory done F001 --behavior ... --where local` exit 2 (guide text), then after I filled the
ticket, exit 0. `./factory status` exit 0 ("Finished: yes ... Nothing is left").

## Findings

1. **The benchmark proof is void.** Severity: high (for the milestone goal).
   `madhoob-harness/docs/benchmark-results.md` shows 8 runs with 1 turn, $0.0000 cost, 2 s wall
   time and 0/4 accepted for both variants. The hidden tests fail the same way in both, so the
   agent changed no code. The runner most likely failed to start or to authenticate. A reader who
   trusts this page gets no signal on whether the harness helps.
   Steps: open the file; read the "Per-task results" and "Summary by variant" tables.

2. **Niche skills did not move out.** Severity: medium.
   `install-anti-slop`, `migrate-oxlint-config` and `database-migrations` are still in the basic
   template, and update does not retire them. The skills folder has 22 entries, not 14 to 16.
   Steps: `ls madhoob-harness/templates/basic/.claude/skills`; `ls madhoob-harness/templates`.

3. **The app installer skips the app's own check suite.** Severity: medium.
   `scripts/build-install-app.mjs` runs typecheck, vitest and dist, not `npm run check` (e2e and
   19 feature checks). An app that breaks those checks installs into /Applications.
   Steps: `node scripts/build-install-app.mjs --dry-run`; compare with the `check` script in
   `madhoobing-harness-ui/package.json`.

4. **The guard matrix does not test the Stop entry point or the board lock, and a hang does not
   fail one case.** Severity: medium.
   Steps: read `madhoob-harness/test/guard-matrix.test.mjs` lines 117-183: it imports `decide()`
   and measures time after the call.

5. **`ticket new` then `done` fails on a first try with a wall of text.** Severity: low.
   A new user (or agent) runs `ticket new`, `start`, `done` and gets exit 2 with one paragraph of
   5 errors. No command fills the sections; the user must edit the file by hand. `ticket new`
   takes no `--goal`, `--why`, `--try` or `--done-when`.
   Steps: init, `./factory ticket new "x"`, `./factory start F001`, `./factory done F001 --behavior y --where local`.

6. **First ticket prints a "board is growing" warning.** Severity: low.
   "1 open now against 0 at the last ./factory next" on the very first ticket is noise.

7. **`factory help ticket` is one paragraph of about 8,000 characters.** Severity: low.
   A user cannot scan it. Steps: `./factory help ticket`.

8. **The push reminder counts harness scaffolding as unverified code.** Severity: low.
   In a fresh project, the pre-push note lists `.agents/skills`, `.claude/settings.json`,
   `.codex/hooks.json` "and 9 more" as changed files no test names.
   Steps: init, commit, add one code file, `git push` to any remote.

9. **`status` says "Finished: yes" with no checks recorded.** Severity: low.
   `done` moved the ticket with only a warning "no checks recorded", and status then says the work
   is finished. Steps: the journey above.

10. **OpenCode gets no board text at session start.** Severity: low. The plugin has no
    `session.created` handler; Claude and Codex both inject it. Steps: read
    `templates/basic/.opencode/plugins/keep-going.js`.

11. **Template AGENTS.md has 5 bytes left of its 8,000-byte limit.** Severity: low. The next
    rule added breaks 4 tests. Steps: `wc -c madhoob-harness/templates/basic/AGENTS.md`.

12. **`release.mjs --check-guards` lists a deleted file and names a module that does not
    exist.** Severity: low. It lists `src/09g-memory-shelves.mjs`, and its pattern names
    `board-guard`. Steps: run the flag.
