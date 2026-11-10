# Test suite audit - 2026-11-10

Scope: `madhoob-harness/test/*.test.mjs` (14 files, 510 tests, 2140 assert calls), the release
guards (`test/template-lock.mjs`, `scripts/shipped-hashes.mjs`, the mirror checks), and how the
root `npm test` runs them. Commit audited: `34958a2`.

## How this audit worked

- This audit wrote one file in the real repository: this report. It made no commit.
- The queue command (`./factory verify run --heavy`) writes a receipt. All runs used one scoped
  receipt, `.factory/artifacts/verify-audit-tests-scratch.json` (scope `audit-scratch`, so it
  cannot move the repository anchor). The board-commit stop hook of another session committed
  that file in `f554695` ("board: update", 09:41). The file is now the same as that commit.
  The owner can delete it.
- A copy of the repository was at `/private/tmp/mh-audit-1110/repo` (Python `shutil.copytree`,
  without `node_modules`, `dist`, `out`, `.factory/artifacts`, `.factory/state`). All edits and
  all mutants were in that copy. The copy kept `.git`, because 5 tests read the git history.
  The copy, the coverage data and the 10899 temp folders that the test runs left are deleted
  (Python `shutil.rmtree`). The scripts and logs stay in `/private/tmp/mh-audit-1110/`
  (6 MB): `mut.py`, `mut2.py`, `logs/mut-results.jsonl`, `logs/mut2-results.jsonl`,
  `logs/timing-summary.txt`, `logs/base-summary.txt`.
- Each test file ran once in the copy with `NODE_V8_COVERAGE`, one file at a time, under `nice`,
  inside one turn of the heavy queue (`./factory verify run --heavy`). All 14 files passed in
  the copy. `factory.test.mjs` takes 132 s; the other 13 take 134 s together.
- The coverage numbers below are V8 line coverage of each child process the tests started,
  merged. A line counts as covered only when each character of it ran. So a line with an
  untaken `? :` branch counts as missed.
- Mutants ran one at a time, niced, in two queue turns. For each mutant the tests with a
  matching name ran first. A mutant that no named test killed got the full relevant files.
- The full `npm test` did not run here. The `factory-bridge/` tests and the UI tests
  (`madhoobing-harness-ui`, vitest) are out of scope, except for the question "does `npm test`
  run them".

## Short answer

The tests protect the main behavior well. 31 of 31 first-round mutants died (dead-session
threshold, memory cap, slots, heavy lock, `next` hand-out rules, pause, budget, supersede,
`project.md`, pre-commit, update and init overwrite rules, board lock, cloud guard). Line
coverage of the CLI is 89.7 %.

The gaps are in four places:

1. Code that no test runs: `agent done`, `agent list`, usage errors, malformed hook input,
   the uninstall guard, some lock race paths. A change there passes the suite.
2. A second round of 29 smaller mutants, aimed at those places and at boundaries: 17 survived
   (section 4.2). The ones that matter: the pre-commit hook lets a modified tracked
   `credentials.md` through, a hook that blocks on malformed input, the stop engine on broken
   `next` output, a session that only moved a ticket, `uninstall` in a folder with no harness,
   `slot free` on another session's slot, a ticket that blocks itself.
3. The release guards. A CLI behavior change can ship with no VERSION change, the lock can be
   rewritten with no VERSION change, and the app bundle mirror has no check in `npm test`.
4. One test that fails by chance under load (caffeinate), plus tests that use machine-wide
   state.

## 1. Coverage map

### 1.1 Totals

| File | Code lines | Fully covered | Test files that run it |
|---|---|---|---|
| `bin/factory.mjs` | 4869 | 89.7 % | all except instructions, judge, codex-lavish* |
| `hooks/engine.mjs` | 258 | 89.5 % | factory, stop-hook, target, reminders, codex-lavish |
| `hooks/claude.mjs` | 84 | 84.5 % | factory, stop-hook, codex-lavish |
| `hooks/codex.mjs` | 60 | 83.3 % | factory, stop-hook, codex-lavish |
| `hooks/cursor.mjs` | 47 | 78.7 % | stop-hook only |
| `.opencode/plugins/keep-going.js` | 43 | 88.4 % | factory |
| `hooks/cloud-guard.mjs` | 146 | 87.7 % | factory, stop-hook |
| `hooks/cloud-question.mjs` | 52 | 75.0 % | factory |
| `hooks/context-recovery.mjs` | 149 | 79.9 % | factory |
| `hooks/board-commit.mjs` | 35 | 80.0 % | factory, stop-hook |
| `hooks/verify-reminder.mjs` | 221 | 84.6 % | reminders, stop-hook |
| `hooks/codex-lavish.mjs` | 260 | 89.6 % | codex-lavish, codex-lavish-global, stop-hook |
| `.githooks/commit-msg` | shell | not measured | factory.test.mjs:1460 (run directly) |
| `.githooks/pre-commit` | shell | not measured | agreement.test.mjs:78 (real `git commit`) |
| `.githooks/pre-push` | shell | not measured | reminders.test.mjs:250 (real `git push`) |

Functions in the CLI that no test runs: `cmdAgentDone` (factory.mjs:4536), `cmdAgentList`
(:4553), `readAgents` (:4470), `memoryTemplateTail` (:5368).

### 1.2 Commands

"Calls" is about how many times the tests name the subcommand (a text count). "Missed" is the count of code
lines of the command function that did not fully run.

| Command | Calls | Missed lines | Tested depth | Not tested |
|---|---|---|---|---|
| `help` | 25 | 2 of 48 | JSON shape, bare call, unknown flag and command exit 2, text checks for slot, status, target, ticket, milestone, verify | `help <unknown>` (:6031); factory.test.mjs:93 checks 4 of 19 commands |
| `create` | 32 | 5 of 44 | whole template, non-empty dir refused, `--with`, `--template`, unknown skill | no directory argument (:1874) |
| `init` | 59 | 5 of 120 | no overwrite, skipped list, own skills, own shim, hooksPath warnings, already a project | - |
| `uninstall` | 32 | 21 of 136 | needs `--force`, keeps project files, from inside the project, user hooks kept | a folder with no harness (:1999-2001); OpenCode config strip branches (:2141, :2934-2946) |
| `update` | 78 | 8 of 157 | old CLI, drifted skills, kept-yours for hooks, agents, agreement, `--dry-run`, bad settings.json | a project with no `.claude/settings.json` (:2851-2857) |
| `next` | 133 | 6 of 214 | order, blocked, waiting, owned, held by a live session, dead session at 31 min, `--peek`, `--as`, `--session`, stall, pause lift | two sessions that ask at the same time (see 1.4) |
| `pause` | 4 | 0 of 11 | hook quiet, `next` lifts it, who paused | - |
| `status` | 13 | 8 of 58 | sessions, estimate, waits, blocker numbers | text output of several lines; unreadable receipt (:5811-5814, :5881) |
| `session limited` | 7 | 2 of 36 | frees tickets, hand-off note, `--until`, `--note`, Claude and Codex hook paths | `git status` fails (:5463) |
| `slot take/free/list` | 4 | 2 of 29 | own number, same again, across projects, dead slot, 8 x 8 parallel takers, no session | `free` by another session; `--as ""` (:5072); text of `list` |
| `memory add` | 28 | 1 of 41 | ids, index, cap, warn, 8 parallel adds, tail kept | - |
| `memory supersede` | 7 | - | old line leaves index, archive keeps text, twice refused | error codes not asserted, only "exit is not 0" |
| `memory retire` | 4 | 2 of 22 | index, archive, frees a line, twice refused | superseded entry retire (:5329); error codes not asserted |
| `memory show/list/index/migrate` | 20 | 7 of 45 | archived entry found, rebuild, old shapes | `show` with no id (:5345) |
| `goal done/continue` | 27 | 3 of 55 | marker per session, refused while goal work is open, cleared by `next` | - |
| `verify run` | 19 | 6 of 67 | pass, fail and exit 1, dirty tree hash, scoped receipt, no check, no repo, heavy lock (13 tests) | empty `--scope` (:4678); non-macOS branch (:4704) on this machine |
| `target run/show/reset` | 54 | 16 of 107 | plateau, cap, regression, changed target, cloud outbox, lock wait | score command exits non-zero (:4961-4965); invalid target block (:4776-4780, :4834-4836, :5024) |
| `report` | 11 | 0 of 21 | bullets, top of progress.md, 6 parallel reports, `--ticket` | - |
| `skills list/drift/enable/disable/sync` | 41 | 20 of 119 | region rewrite both ways, own skills, drift, required skill | enable from a vendored CLI with no templates (:802-806); unknown subcommand (:797-799) |
| `agent start` | 1 | 10 of 35 | one call, as a fixture for the recovery hook (factory.test.mjs:1436) | missing ticket or brief, `--kind`, `--name` |
| `agent done` | 0 | 16 of 16 | none | all of it |
| `agent list` | 0 | 12 of 12 | none | all of it, `--all` |
| `ticket new` | 267 | 2 of 78 | ids, types, blockers, owner, 8 and 24 parallel writers, shape warnings | no title (:3534) |
| `ticket move` | 155 | 3 of 116 | pure move, session claim, takeover, wait cleared, evidence linked, commits, outbox | two sessions that move the same ticket at the same time |
| `ticket wait` | 32 | 4 of 45 | stop instead of hand-out, twin warning, default warning, cloud outbox | no id, unknown id (:3844, :3853) |
| `ticket own` | 10 | 7 of 27 | person owner, `--clear`, line break refused | no owner given (:3902-3906), unknown id |
| `ticket block` | 7 | 6 of 24 | set and clear | unknown blocker (:3943), unknown id, no blocker (:3940) |
| `ticket list/show` | 35 | 4 of 33 | filters, evidence fields | bad `--status` (:4206), unknown id (:4235) |
| `ticket renumber` | 1 | 5 of 24 | one repair of a duplicate | no path, bad id (:3956-3966) |
| `ticket checks` | 3 | 14 of 53 | plain commands, a `verify run` receipt, a failed receipt refused | no id (:3709), unreadable receipt (:3717), no command (:3741) |
| `ticket evidence`, `milestone evidence` | 9 | 4 of 21 | dated line, no duplicate, missing path, local-only mark | no id, unknown item (:3820-3830) |
| `milestone new/list/show/requires` | 83 | 11 of 153 | goal, counts, requires, excused work, elsewhere | no title, unknown id for `requires` (:4307-4317), `--requires` flag form (:4313) |

Global parser: a flag with no value (`--milestone` at the end, factory.mjs:211-213) has no
test. An unknown subcommand of `session`, `memory`, `goal`, `verify`, `target`, `ticket` and
`milestone` (:6111-6190) has no test. `--help` as a flag has no test.

### 1.3 Hooks: lines no test runs

- Malformed stdin. `claude.mjs:23-25`, `codex.mjs:20-22`, `cursor.mjs:20-22`,
  `cloud-guard.mjs:18-21`, `cloud-question.mjs:15-18`. Each exits 0 today. No test sends bad
  input, so a change of that exit code passes the suite. Exit 2 from a PreToolUse hook blocks
  the tool call.
- `engine.mjs:297-299`: `next` prints text that is not JSON. The engine allows the stop. No test.
- `engine.mjs:140`: a project root with no `.factory/cli.mjs`. No test.
- `board-commit.mjs:33`: detached HEAD. No test. Of the 6 in-flight states in the list
  (`board-commit.mjs:23`), only a merge has a test (factory.test.mjs:1388).
- `cloud-guard.mjs:110-112`, `cloud-question.mjs:36-37, 49-50`: unreadable config and state.
- `cursor.mjs` runs in one test file only (stop-hook.test.mjs). `factory.test.mjs:2568-2575`
  checks its wiring, not its decision.

### 1.4 Gaps ranked by risk

1. **Work handed to two sessions.** `next` gives the same ticket to two sessions until one of
   them moves it, and a second `ticket move <id> in-progress` from another session takes a live
   session's ticket with exit 0. Shown in the copy: session A and B both got `F001` from
   `next`; A moved it; B moved it and got `claimed: true, previousSession: "A"`.
   `factory.test.mjs:2433` asserts that this takeover works. No test covers two sessions that
   start the same ticket at the same time, and no test says a live holder is protected.
   This is a product rule first and a test gap second.
2. **A hook that traps the user.** Malformed stdin and broken `next` output have no test in any
   of the 5 adapters and guards (1.3). Pause, budget, subagent release, goal-done and
   background jobs are well tested.
3. **Update or uninstall touching project files.** `uninstall` in a folder with no harness
   (:1999) has no test. The kept-yours rules for hooks, agents, skills, agreement and
   `project.md` are tested and each mutant died.
4. **Lost tickets or memory.** Covered well: parallel `ticket new`, `memory add` and `report`,
   archive on supersede and retire, crash between the two memory writes. Not covered:
   parallel `memory supersede` or `retire`, parallel `ticket move`, a board lock whose live
   holder is slower than 10 s (`LOCK_STALE_MS`, factory.mjs:1274: the lock is taken from a
   live holder; no test and no guard).
5. **Heavy lock race paths.** `tryHeavyLock` put-back for a live holder (:1429-1433) and the
   write-denied error (:1407-1410) have no test.
6. **`agent done` and `agent list`.** No test at all.
7. **`target run` with a score command that fails** (:4961-4965). No test.

## 2. Weak tests

### 2.1 Tests that cannot fail, or nearly

- `factory.test.mjs:93` "every command has help detail" checks 4 of 19 commands.
- `factory.test.mjs:85` `assert.ok(data.commands.length >= 5)`. There are 19.
- `factory.test.mjs:89` "bare factory prints help" checks the exit code only.
- `factory.test.mjs:791` "action is one of implement, plan, stop" checks 2 actions. `climb`
  exists since version 27.
- `factory.test.mjs:199` "a created project passes its own checks" has no assertion. It can
  fail only when `npm test` in the new project throws, and that project's one test is
  `1 + 1 === 2` (`templates/basic/test/smoke.test.mjs`).
- 15 assertions are `assert.notEqual(code, 0)` with no error code. A crash (exit 4) passes
  them: factory.test.mjs:2688, 2706, 2707, 2715, 2725, 2726, 2727, 2757, 2768, 3009, 4649,
  4680; heavy.test.mjs:124; stop-hook.test.mjs:142; target.test.mjs:158. Some have a second
  assertion on the output next to them (2757, 4649, 124). The memory ones (2706-2727) do not.
- These error codes exist in the CLI and no test names them: `already-retired`,
  `already-superseded`, `bad-flag`, `bad-id`, `bad-milestone`, `bad-target`, `bad-template`,
  `bad-ticket`, `heavy-lock`, `no-harness-here`, `no-such-agent`, `no-such-command`,
  `no-such-directory`, `no-such-entry`, `no-target`, `target-not-empty`.
- `agreement.test.mjs:207` skips a root skill folder that does not exist (`continue` at :212).
  A required skill deleted from the repository root passes.
- `heavy.test.mjs:204` skips the test when another real heavy check holds the machine lock.
  On this machine another project held that lock for most of this audit.

### 2.2 Tests that only freeze wording

10 tests with 93 assertions read a shipped markdown file and match fixed sentences. They run
no code:

- `instructions.test.mjs:10, 22, 35, 52, 60` - 31 assertions on `AGENTS.md`, two `SKILL.md`
  files and `docs/harness-measurement.md`.
- `agreement.test.mjs:105, 119, 135, 157, 227` - 62 assertions on `AGENTS.md` and skills.

They protect one thing: a rule sentence does not vanish by accident. They do not prove that
any agent or any code follows the rule. They break on each rewording, and the fix is to edit
the regex, so they train the habit "change the test to match". 3 more tests check the same
sentences in a generated marketing agreement (`agreement.test.mjs:242, 253, 364`); those also
prove the section composition, which is behavior.

Useful exceptions in the same files:

- `agreement.test.mjs:148` ties the wait line in `AGENTS.md` to the text in `engine.mjs`.
- `agreement.test.mjs:183` (no model name in shipped files) is a real invariant.
- `agreement.test.mjs:221` runs the linter on the agreement.
- `agreement.test.mjs:130` holds `AGENTS.md` under 19930 bytes. The comment shows 6 raises of
  that number. It is a budget that moves with each feature.

About 12 more tests match help or push text (`factory.test.mjs:619, 3031, 3294, 3947, 4363`;
`heavy.test.mjs:215`; `target.test.mjs:200, 420`; `cli-safety.test.mjs:332, 361`;
`stop-hook.test.mjs:163`; `factory.test.mjs:3041`). Help text is what an agent reads, so these
have more value than the markdown ones.

### 2.3 Tests that copy the implementation

- `agreement.test.mjs:57-63` `withoutRegion` is a copy of `strippedAgreement`
  (factory.mjs:3070). Both sides of each comparison go through the copy, so the risk is low.
- `scripts/shipped-hashes.mjs:38-44` (`stripped`) and `:46-54` (`marketingAgreement`) are
  copies of CLI logic, and the comment says so. The guard test `cli-safety.test.mjs:632`
  compares the block with the generator only. When the CLI's own strip changes and the script
  does not, the hashes keep the old algorithm and that guard still passes. One behavior test
  (`cli-safety.test.mjs:605`) covers one old commit.
- `heavy.test.mjs:197` builds the lock path the same way as `heavyLockPath`.
- `test/template-lock.mjs:30`, `factory.test.mjs:13`, `cli-safety.test.mjs` read `VERSION`
  with the same regex. A change of that line's shape breaks all three with a null error.

### 2.4 Tests that depend on the machine

| What | Where | Effect |
|---|---|---|
| powerd, through `pmset -g assertions` | stop-hook.test.mjs:215 | fails by chance under load (section 3) |
| The real machine lock `/tmp/factory-heavy-<uid>.lock` | heavy.test.mjs:195-213 | takes the real lock when it is free, so a real session waits on a test; skips when it is held; a holder that appears between the read at :200 and the spawn at :210 makes the test wait, and the 60 s timeout then fails it |
| Real `sleep 2` and millisecond limits | heavy.test.mjs:85-99, 103-115, 117-126, 128-139, 141-149, 161-173, 177-192 | about 20 s of sleep per run; upper limits `took < 5800` (:112), `waits[1] < 4000` (:97), `< 3000` (:135, :147) can fail on a slow machine |
| `Date.now()` minus 29 and 31 minutes | cli-safety.test.mjs:255, 264; stop-hook.test.mjs:458; factory.test.mjs:4643 | safe: 1 minute of margin |
| The real temp folder, with no clean-up | factory.test.mjs:43-53, stop-hook.test.mjs:30-34, cli-safety, target, heavy, reminders | one run of `factory.test.mjs` leaves 553 folders. `$TMPDIR` held 5429 `factory-test-*`, 976 `stop-hook-*`, 649 `reminder-*`, 484 `factory-safety*`, 242 `target-test-*`, 160 `heavy-test-*` folders on 2026-11-10 |
| The user's global git config | each `gitRepo()` helper, for example factory.test.mjs:57, stop-hook.test.mjs:36 | `commit.gpgsign`, a global `core.hooksPath` or a commit template changes the result. No test sets `GIT_CONFIG_GLOBAL` |
| The git history of this repository | cli-safety.test.mjs:581-634 (commits `b5c34dd`, `baea914`, `2d9be45`), `scripts/shipped-hashes.mjs` | fails in a shallow clone, a tarball, or after a history rewrite |
| The state of this repository's own install | cli-safety.test.mjs:217-223, agreement.test.mjs:148, 207-219, 233, instructions.test.mjs:45 | intended: these are the mirror guards |
| `npm` on PATH | factory.test.mjs:199 | - |
| The session id of the terminal | cleaned in each helper (`cleanEnv`) | safe |
| The slot folder | factory.test.mjs:4633, 4663 use `FACTORY_SLOT_DIR` | safe |
| Network | none found | safe |

`target.test.mjs:18` and `heavy.test.mjs:17` give each file its own heavy lock. That is right.
Only `heavy.test.mjs:195` uses the real one.

## 3. Flaky tests

### 3.1 "verify run uses caffeinate -i on macOS" (stop-hook.test.mjs:210)

The test runs `verify run` with this check command:
`pmset -g assertions | grep "caffeinate asserting on behalf of '/bin/sh' (pid $$)"`.

Why it fails: `caffeinate -i <command>` starts the command and registers its power assertion
with powerd. The two are not ordered. Under load the shell reaches `pmset` before powerd lists
the assertion, `grep` finds nothing, and the check exits 1. The test then reads "the check
shell is kept awake: 1 !== 0".

Proof:

- Outside the test, 40 runs of
  `caffeinate -i /bin/sh -c "pmset -g assertions | grep -q ..."` at load average 14: 2 failed.
  With one more command (`true;`) before `pmset`: 0 of 40 failed.
- The test itself, 5 runs, queued and niced, load average 8: runs 2 and 4 failed
  (`/private/tmp/mh-audit-1110/logs/timing-summary.txt`).

How to make it deterministic: do not ask powerd. Put a stub named `caffeinate` first on
`PATH`. The stub writes its arguments to a file, then runs the rest. Assert the arguments are
exactly `-i`, `/bin/sh`, `-c`, `<command>`, and that exit code 3 passes through. Tried in the
copy with the unchanged CLI: 20 of 20 runs passed, the arguments were `-i|/bin/sh|-c|exit 3|`
and the receipt had `"exitCode": 3`. The stub:

```sh
#!/bin/sh
printf "%s\n" "$@" > "$CAFF_LOG"
shift
exec "$@"
```

Keep the real `pmset` check, if wanted, as one optional smoke test that retries for some
seconds. It must not be in the default run.

### 3.2 Five runs each, queued and niced

| Test | Runs | Failures |
|---|---|---|
| stop-hook: verify run uses caffeinate | 5 | 2 |
| heavy: F073 `heavy: 2`, a third waits | 5 | 0 |
| heavy: F067 two parallel `verify run --heavy` | 5 | 0 |
| heavy: F068 status sums the lock wait | 5 | 0 |
| heavy: B058 two TMPDIR values | 5 | 0 |
| factory: slot race, 8 parallel `ticket new`, 24 parallel writers | 5 | 0 |

Load average during these runs: 8.2 falling to 4.9. The heavy tests held. Their upper time
limits (2.4) stay a risk on a slower or busier machine.

## 4. Mutation spot-check

Each mutant is one small edit in the copy. "Killed" means a behavior test failed. The guard
tests that fail for any edit (`C16`, `VERSION rises`, `B049 shipped hashes`, `C027 root equals
template`) do not count as a kill.

### 4.1 Round 1: the named risks - 31 mutants, 31 killed

| # | Mutant | Killed by |
|---|---|---|
| M01 | dead-session threshold 30 -> 300 min | cli-safety: next frees an in-progress ticket ... 30 minutes |
| M02 | memory index cap 120 -> 121 | factory: the memory index warns at 100 and refuses at 120; memory retire ... |
| M03 | slot take ignores slots another project holds | factory: slot take gives each live agent its own number |
| M03b | slot take without the machine lock | factory: slot take never gives a dead slot to two live agents |
| M04 | `heavy: N` ignored, always 1 | heavy: F073 heavy: 2 lets two run |
| M04b | heavy lock removed at exit when another process owns it | heavy: F067 releases the lock only while it still owns it |
| M04c | `target run` takes no heavy lock | heavy: F067 target run takes the same lock |
| M04d | default heavy limit 1 -> 2 | heavy: 3 tests |
| M05 | `next` returns a ticket that waits on the user | factory: 3 tests |
| M05b | `next` returns a person-owned ticket | factory: 2 tests |
| M05c | `next` returns a ticket a live session holds | factory: 3 tests |
| M06 | stop engine ignores `factory pause` | factory: factory pause quiets the hook |
| M06b | continuation budget never ends | factory: 6 tests |
| M06c | stop engine holds a subagent | factory: 2 tests |
| M06d | stop engine ignores goal-done | factory: goal done releases the session |
| M07 | supersede keeps the old index line | factory: memory supersede retires the old line; recovery hook |
| M08 | update overwrites `.factory/project.md` | agreement: 3 F059 tests |
| M09 | pre-commit allows `credentials.md` | agreement: F048 pre-commit refuses |
| M10 | update overwrites an edited hook | factory: update keeps an edited hook |
| M11 | init overwrites a project file | factory: 3 tests |
| M13 | writers run without the board lock | factory: 8 parallel ticket new; parallel writers; stale lock |
| M14 | cloud guard allows `git push --force` | factory: 2 tests |
| M15 | `session limited` keeps the claim | stop-hook: 5 F053 tests |
| M16 | `goal done` accepted with open goal work | stop-hook: D108 |
| M19 | session id path check removed | cli-safety: C8 |
| M25 | superseded and retired text not archived | factory: 4 tests |
| M28 | engine does not pass `--session` | factory: hook pushes free work past a held ticket |
| M29 | Claude adapter: each session "took work" | factory: hook stays silent for a session that only answered questions |
| M31 | `verify run` exits 0 on a failed check | proof: 2 tests |
| M40 | update overwrites an agreement with user lines | agreement: F059 |
| M41 | update rewrites a project-owned skill | factory: 4 tests |

Raw results: `/private/tmp/mh-audit-1110/logs/mut-results.jsonl`.

### 4.2 Round 2: smaller edits, aimed at thin spots

29 mutants, 12 killed, **17 survived**. A survivor is a behavior change that the suite accepts.

Survivors, ranked by risk:

| # | Mutant (file) | Why no test fails | Risk |
|---|---|---|---|
| R14 | pre-commit checks only an added `credentials.md`: `--diff-filter=ACMR` -> `A` (`.githooks/pre-commit`) | agreement.test.mjs:78 stages the file with `git add -f` only. A tracked copy that changes is the case the hook's own comment names, and no test has it | secret in git history |
| R06 | `cloud-guard.mjs` exits 2 on malformed stdin (:18-21) | no test sends bad input. The same lines are unrun in `claude.mjs`, `codex.mjs`, `cursor.mjs`, `cloud-question.mjs` | a hook that blocks each Bash call |
| R08 | stop engine pushes when `next` prints text that is not JSON (`engine.mjs:297-299`) | lines never run | a stop hook that pushes on a broken CLI |
| R47 | Claude adapter: `ticket move` no longer counts as "took work" (`claude.mjs:77`) | each test transcript has a `next` call. stop-hook.test.mjs:120 (M3) also uses `next` | a session that only moved a ticket can stop with it in progress |
| R03 | `uninstall` runs in a folder that has no harness (factory.mjs:1999-2001) | lines never run | uninstall deletes files in a project that is not a harness project |
| R17 | `slot free` frees the slot of another session with the same name (factory.mjs:5095) | factory.test.mjs:4646 frees an own slot only | two agents on the same ports |
| R38b | a ticket can block itself (factory.mjs:3944) | no test | a ticket `next` never returns |
| R38 | `ticket block` accepts a blocker that does not exist (:3943) | no test. `ticket new --blocked-by` has one (factory.test.mjs:237) | same |
| R18 | `target run` stores a score when the score command exits non-zero (:4960) | each test score command exits 0 | a broken build counts as a run |
| R15 | board-commit hook commits during a rebase, cherry-pick, revert or bisect (`board-commit.mjs:23`) | only a merge has a test (factory.test.mjs:1388) | the hook breaks a rebase in flight |
| R15b | board-commit hook commits on a detached HEAD (:33) | line never runs | a commit that no branch holds |
| R13d | push reminder anchors on a receipt whose revision is not an ancestor of HEAD (`verify-reminder.mjs:200`) | no test has a receipt from another branch | the reminder reports the wrong change set |
| R13c | push reminder anchors on a receipt with `result: pass` and a red check (:199) | reminders tests set `result` and the checks together | low: a hand-written receipt |
| R01 | `agent done` throws (factory.mjs:4536) | no test calls it. `agent list` is the same | the recovery of a lost agent brief |
| R10 | `next` resumes in-review before in-progress (factory.mjs:1498) | factory.test.mjs:564 compares started work with todo only | low: order |
| R12 | acceptance-check warning at 6, not 7 (:1575) | tests use 8 checks and few checks, not 7 | low: a warning |
| R12b | hub warning at 2, not 3 (:1574) | tests use 4 waiters and few waiters, not 3 | low: a warning |

R13d shows the cost of the flaky test. In the full run of `stop-hook.test.mjs` for R13d the
only failure was "verify run uses caffeinate", which has nothing to do with the mutant. A
person who reads that run thinks the suite caught the change. It did not.

Killed in round 2:

| # | Mutant | Killed by |
|---|---|---|
| R09 | stop engine uses an unsafe session id in file names | stop-hook: B040 no hook writes outside .factory/state |
| R11 | Claude adapter budget 6 -> 60 | factory: progress resets the budget; budget still runs out |
| R13 | reminder anchors on a scoped receipt | reminders: a scoped or failed report cannot hide changes |
| R13b | reminder anchors on a failed receipt | same test |
| R16 | `update --dry-run` rewrites the agreement | factory: version 11 upgrades ... preserves edited agreements. No test with "dry-run" in its name caught it |
| R26 | `ticket checks` accepts a receipt with no worktree state | proof: a receipt preserves the tested revision |
| R44 | stop engine pushes a late background job on each stop | stop-hook: a running background job is owned work |
| R60 | board lock exit handler deletes the next holder's lock | factory: parallel writers never share an id |
| R70 | Cursor budget above Cursor's loop limit | stop-hook: F003 the Cursor budget hands back |
| R71 | `next` does not lift a pause | factory: factory pause quiets the hook |
| R72 | a move to todo keeps the session claim | factory: a move to in-progress records the session |
| R73 | `next` keeps the limited marker | stop-hook: F053 a limited session that wakes |

Not run, because the lines never run in any test, so no test can fail (1.2, 1.3): a flag with
no value (factory.mjs:211-213), `update` with no `settings.json` (:2851-2857), the heavy lock
put-back (:1429-1433), malformed stdin in the 4 other hook entry points.

Raw results: `/private/tmp/mh-audit-1110/logs/mut2-results.jsonl`.

## 5. Release guard rails

### 5.1 What runs in `npm test`

Root `package.json`: `node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs`.

| Guard | In `npm test`? | Where |
|---|---|---|
| Template hash equals `test/template.lock`, and its version equals `VERSION` | yes | factory.test.mjs:1753 imports `template-lock.mjs` |
| Shipped-hash block in the CLI equals what the script generates | yes | cli-safety.test.mjs:632 |
| `.factory/cli.mjs` byte-equal to `bin/factory.mjs`, `.factory/version` equals `VERSION` | yes | cli-safety.test.mjs:217 (C16) |
| Root `AGENTS.md`, root skills and `.githooks/pre-commit` equal the template | yes | agreement.test.mjs:207, instructions.test.mjs:45 |
| Root `.factory/hooks/*` equal the template hooks | no | no test |
| Root `.githooks/commit-msg` and `pre-push` equal the template | no | no test |
| `madhoobing-harness-ui/resources/harness` equal to `madhoob-harness` | no | no test in `npm test`, and none in the UI tests. `npm run build` in the UI rewrites the copy (`scripts/embed-harness.mjs`), but the committed copy has no check |
| A `VERSION_NOTES` line for the current `VERSION` | no | no test |
| The UI tests (vitest) | no | `npm test` at the root does not run them |

Nothing forces `npm test` before a push. There is no CI workflow (`.github/` does not exist),
and `.githooks/pre-push` only warns.

### 5.2 Can a release slip through? Tried in the copy

Each row is one experiment. "Guards" is the result of the 6 guard tests after the step.

| # | Step | Guards |
|---|---|---|
| E1 | Change CLI behavior (30 -> 300 minutes). Nothing else. | C16 fails. Correct. |
| E2 | E1, then copy the CLI to `.factory/cli.mjs`. `VERSION` stays 30. | **All pass.** The UI mirror is stale and nothing says so. |
| E3 | Change a shipped hook. Nothing else. | `VERSION rises` and `B049` fail. Correct. |
| E3b | E3, then run `node test/template-lock.mjs` with `VERSION` still 30. | **`VERSION rises` passes.** Only B049 fails. |
| E3c | E3b, then run `scripts/shipped-hashes.mjs` and copy the CLI. | **All pass** with `VERSION` 30, a stale root `.factory/hooks/engine.mjs` and a stale UI mirror. |
| E4 | Raise `VERSION` to 31 with no `VERSION_NOTES` line, rerun the lock, copy the CLI, write `.factory/version`. | **All pass**, and no version test fails. |

What this means:

1. **The test named "VERSION rises whenever the template changes" does not prove that.** It
   proves that somebody ran `template-lock.mjs` after the last template change. The lock holds
   the current hash only, so it cannot tell "raised" from "rewritten". A project then stays on
   version 30 with old hooks and `harnessBehind` says nothing (E3b, E3c).
2. **A change of CLI behavior needs no version at all** (E2). The template hash covers
   `templates/` only. Projects with the old vendored CLI are not told they are behind.
3. **The app bundle can ship stale** (E2, E3c). No test compares
   `madhoobing-harness-ui/resources/harness` with `madhoob-harness`. Today the two are equal
   (`diff -rq` of `bin` and `templates` shows no difference).
4. **This repository's own hooks can go stale** (E3c). C16 compares the CLI and the version
   only.
5. **A version can ship with no note** (E4). `harnessBehind` then tells a project it is behind
   and names nothing.

A fix for 1 and 2 that needs no new process: keep in the lock one line per version,
`<version> <template hash> <CLI hash without the generated block and the VERSION line>`, and
fail when the current hashes differ from the line of the current version while that version
is already in git history (`git show HEAD:madhoob-harness/test/template.lock`). Then a rewrite
of the lock at the same version fails. For 3 and 4: one test that walks both trees and compares
bytes, like `agreement.test.mjs:207` does for skills.

## 6. What is solid

- The hand-out rules of `next`: blocked, waiting, person-owned, held by a live session, dead
  session, ambiguous board. Each mutant died, most by 2 or 3 tests.
- Stop engine: pause, budget, said-once, subagent, goal-done, background jobs, `--session`.
- Memory: cap, warn, supersede, retire, archive, migrate, crash between the two writes,
  parallel adds.
- Concurrency of writers: 8 and 24 parallel `ticket new`, 8 parallel `memory add`, 6 parallel
  `report`, 8 rounds of 8 parallel `slot take`. Removing either lock is caught.
- Heavy lock: limit, config and environment override, nested run, dead holder, ownership at
  release, `target run`, TMPDIR.
- update, init and uninstall ownership rules: project files, edited hooks, agents, skills,
  agreement, settings, shim, `project.md`.
- Session id safety, CRLF and CR-only tickets, line breaks in fields.
- The helpers clean the host session ids from the environment, so the suite gives the same
  result inside an agent session.
- The tests run the real CLI as a child process and real hooks with real stdin. Very few mocks.

## 7. Recommended changes, in order

1. Make the caffeinate test deterministic with a PATH stub (3.1).
2. Lock: bind hash to version so a rewrite at the same version fails; include the CLI (5.2).
3. Add the two mirror tests: UI bundle and root `.factory/hooks`, `.githooks` (5.2).
4. Decide the rule for a second session that moves a live session's ticket, then test it (1.4).
5. Add tests for the survivors in 4.2.
6. One table-driven test for malformed stdin on all 5 hook entry points: exit 0, no output.
7. One table-driven test for usage errors: each subcommand with no argument gives exit 2 and a
   named error code. Replace the 15 bare `notEqual(code, 0)` with the code name.
8. Tests for `agent done` and `agent list`.
9. `heavy.test.mjs:195`: stop using the real machine lock, or run it only on request.
10. Clean the temp folders (`t.after`), and set `GIT_CONFIG_GLOBAL=/dev/null` and
    `GIT_CONFIG_NOSYSTEM=1` in the helpers.
11. Move the 93 wording assertions to one snapshot of headings, or delete them. Keep :148,
    :183 and :221.
12. A test that `VERSION_NOTES` has a line for `VERSION`.

## 8. Defects seen on the way (not test defects)

- `factory.mjs:1785` sorts version numbers with `.sort()` and no compare function. Numbers
  then sort as text: `[8, 9, 10, 11, 28].sort()` gives `[10, 11, 28, 8, 9]`. The "Behind:"
  notes come out in the wrong order for a project older than version 10. No test sees it.
- A flag error under `--json` prints plain text. `factory ticket new X --milestone --json`
  prints `error: --milestone needs a value`, because the parser fails before JSON mode is set
  (factory.mjs:197-225, :6084). Help says "Every command takes --json".
- The heavy lock file says `since` = the time the process began to wait, not the time it got
  the lock (factory.mjs:1362: the record is built before the wait loop). A holder that got the
  lock after 06:24Z had `since: 06:07:24Z` in the file.
- The heavy queue has no order. Waiters poll each 100 ms and the first poll after a release
  wins (factory.mjs:1366-1384). A check that began to wait first can get its turn last.
- `cloud-guard.mjs:159` does not see a force push written as `git push origin +main`.
- The board-commit hook commits each file under `.factory/artifacts/` that git takes, also a
  file another session is still writing. During this audit it committed this audit's scratch
  receipt and another agent's `cli.md` in one "board: update" commit (`f554695`).
