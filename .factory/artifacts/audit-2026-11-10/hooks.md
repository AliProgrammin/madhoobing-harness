# Hooks audit - 2026-11-10

Scope: `madhoob-harness/templates/basic/.factory/hooks/`, `.opencode/plugins/keep-going.js`,
`.claude/settings.json`, `.codex/hooks.json`, `.cursor/hooks.json`, `.githooks/`.
Paths below are relative to `madhoob-harness/templates/basic/` unless they start with another folder.

Method: each adapter got the JSON its host sends, on stdin, in fresh temp projects made with
`node madhoob-harness/bin/factory.mjs create`. The OpenCode plugin ran with a stub `client`.
Host transcript shapes were checked against real local files: 321 Codex rollouts and 115 Cursor
transcripts. No file in the repo was changed. The full test suite was not run. All temp folders
are deleted.

Versions on this machine: Claude Code 2.1.322, codex-cli 0.138.0, cursor-agent 2026.10.19,
opencode 1.19.4, node 26.12.1.

---

## 1. Decision table of `engine.mjs` (`decide`)

Rows are in evaluation order. The first row that matches gives the result.

| # | Condition (input, state) | Result | Line |
|---|---|---|---|
| 1 | `isSubagent` | allow, silent | 130 |
| 2 | `sessionId` is not one plain word | allow, silent | 131 |
| 3 | `!tookWork` and no `ownedWait` | allow, silent | 136 |
| 4 | No `.factory/tickets/todo` above `cwd`, or no `.factory/cli.mjs` | allow, silent | 139-140 |
| 5 | `.factory/state/hook-pause` exists | allow, silent | 144 |
| 6 | `ownedWait` (Codex Lavish review), fewer than 3 tries (1 for an ended review) | push, the Lavish text | 148-161 |
| 7 | `ownedWait`, tries spent | allow, silent | 157 |
| 8 | `goal-done-<session>` exists, or `sharedGoalMarker` and `goal-done-session` exists | allow, silent | 176-177 |
| 9 | Background jobs present, one or more past its timeout | push "Background job X has run past its timeout of N min", clock restarts | 250-262 |
| 10 | Background jobs present, 3 or more stops in a row, board has in-progress or in-review, note not said for this board shape | say (bg note), once | 271-276 |
| 11 | Background jobs present, all other cases | allow + status "Waiting on background work: ..." | 277 |
| 12 | `next --peek` fails, then bare `next` fails or gives no JSON | allow, silent | 290-299 |
| 13 | `next.action == climb`, key `climb:<milestone>:<entries>` not said | push, once for each scored run | 305-316 |
| 14 | `next.action == climb`, key said | allow, silent | 223 |
| 15 | `next.action` is `plan` or `stop`, no `waiting` | allow, silent. Counter and said-store reset | 320-324 |
| 16 | `next.action` is `stop`, one wait | allow + status "Waiting on your answer: <id> - <text>" | 328-334 |
| 17 | `next.action` is `stop`, several waits | allow + status "Waiting on your answers to N tickets: ..." | 335-341 |
| 18 | `implement`, ticket in-review, review gates on, key not said | say, once | 351-357 |
| 19 | `implement`, ticket in-review, gates on, key said | allow, silent | 223 |
| 20 | `implement`, counter at `maxContinuations`, `spent:<id>` not said | say "N automatic continuations are spent", once | 364-372 |
| 21 | `implement`, counter at max, said | allow, silent | 223 |
| 22 | `implement` (todo, own in-progress, own in-review with gates off, a freed ticket) | push "The board still has unblocked work: ...", counter + 1 | 375-391 |

Side rule: the counter of row 22 resets each time the list of files in `in-progress`, `in-review`
or `done` changes, for the whole board (lines 187-210).

Inputs the engine does not have: the session goal, the last assistant message, a question to
the user, a plan that waits for approval, the kind of a background job, the mode (`local` or
`cloud`), the handoff line.

### How each adapter renders a result

| Engine result | Claude | Codex | Cursor | OpenCode |
|---|---|---|---|---|
| push | `decision: block` | `decision: block` | `followup_message` | new prompt |
| say (spent) | `additionalContext` (agent reads it) | `systemMessage` (user reads it) | `followup_message` | new prompt |
| say (gates, bg) | `additionalContext` | `systemMessage` | dropped | new prompt |
| allow + status | `systemMessage` | `systemMessage` | dropped | dropped |
| Background jobs | read from `background_tasks` | never seen | never seen | never seen |
| Budget | 6 | 6 | 4, then hand-back as number 5 | 6 |
| Heartbeat at stop | no | yes | yes | no |
| Usage limit | `StopFailure` frees tickets | Stop frees tickets | each `status: error` frees tickets | no prompt, no ticket freed |

---

## 2. Recorded outputs for each case

`push` = the board push. `silent` = no output. `line` = the one-line wait message.

| Case | Claude | Codex | Cursor | OpenCode |
|---|---|---|---|---|
| Empty board | silent | silent | silent | silent |
| Todo work, session took no work | silent | silent | silent | silent |
| Todo work, no goal, took work, 8 stops | push x6, spent note, silent | push x6, spent note (to the user), silent | push x4, spent note, silent x3 | push x6, spent note, silent |
| Goal continue, work left | push | push | push | push |
| Goal done, other milestone has todo | silent | silent | silent | silent (shared marker) |
| Paused | silent | silent | silent | silent |
| Paused by another session | silent | silent | silent | silent |
| Only ticket waits on the user, 2 stops | line x2 | line x2 | silent | silent |
| Two tickets wait | line (plural) | line (plural) | silent | silent |
| One waits, one todo | push for the todo | push | push | push |
| Own in-progress, background job runs, 5 stops | line, line, bg note, silent, silent | push x5 | push x4, spent | push x5 |
| Own in-progress, no job, 8 stops | push x6, spent, silent | same | push x4, spent, silent | same as Claude |
| Job past timeout | push once, then waits. Shell 30 min, subagent 60 min | not possible | not possible | not possible |
| Model asked the user a question, todo left | push | push | push | push |
| Usage limit | exit 0, ticket freed, reset time and note written | exit 0, ticket freed, reset time and note written | ticket freed, no reset time, no note | no prompt, ticket not freed |
| Second live session holds the only ticket | silent | silent | silent | silent |
| Second session holds F001, F002 todo | push F002 | push F002 | push F002 | push F002 |
| Dead session (31 min) holds the only ticket | push F001 | push F001 | push F001 | push F001 |
| Cloud mode, todo | push (same text as local) | push | push | push |
| Cloud mode, only ticket waits | line, outbox has the question | line | silent | silent |
| Own in-review, gates off | push | push | push | push |
| Subagent stop | silent (`agent_id`) | not raised | not raised | silent (`parentID`) |
| User abort | no Stop event | no Stop event | `status: aborted`, silent | push (stub run, see H5) |

---

## 3. Findings

### High

#### H1. A long-lived background task hides all unstarted work (Claude Code)

- Input: board with F001 and F002 in `todo`, session ran `./factory next`, Stop payload has
  `background_tasks: [{ id: "srv", type: "shell", status: "running", description: "dev server", command: "npm run dev" }]`.
- Actual output, 5 stops in a row: `{"systemMessage":"Waiting on background work: dev server. No other action is needed."}`.
  With the same board and no background task: `{"decision":"block","reason":"The board still has unblocked work: F001 ..."}`.
- Cause: `engine.mjs:241-278`. Each job in the list sends the decision down the job path, and
  that path returns before `next` runs. The bg note at line 271 counts only in-progress and
  in-review, so todo work never earns it. `claude.mjs:98-102` passes each task and does not
  tell a dev server, a watcher or a monitor from an owned build.
- Effect: the stall that the hook exists for ("announces M2, then stops") passes without a word
  while a dev server runs. The user also reads "No other action is needed", which is false.
  Each 30 minutes the agent gets "Background job dev server has run past its timeout" for a
  healthy server.
- Fix: on the job path, still run `next --peek`. When it returns `implement` for a `todo` ticket,
  push. Keep the silent wait only for own in-progress or in-review work. Or let the adapter
  pass only jobs that end (subagents, and shells started in this turn).

#### H2. A question to the user is pushed as an early stop (all hosts)

- Input: F001 in `todo`, session ran `next`, last assistant text
  "Which one do you want: Postgres or SQLite?".
- Actual output: push on all four hosts, again on the second stop. Up to 6 times (4 on Cursor).
- Cause: the engine has no input for a question. `engine.mjs:320` allows a stop only for
  `action != implement`. The adapters do not read the last message for this.
- Decision that disagrees: D021 "A question ends the turn". D010 "supportive, never an
  enforcer". The agreement: "ask all remaining questions in one batch, and stop".
- The only exits are `ticket wait` on a ticket, `goal done`, or `pause`. A question that
  belongs to no ticket (a plan approval, a scope question) has no exit. The push text itself
  says "Stop only when ... a plan awaits approval", but the hook cannot see that state and
  pushes again.
- Fix: one of these. (a) A CLI state for it, for example `./factory ask "<question>"`, which
  the engine allows on until the next `next`. (b) The adapters pass `askedUser` when the last
  assistant message ends in a question, and the engine then says the push once, not 6 times.

#### H3. Moves by another session reset the budget, so a stuck session is pushed without end

- Input: Codex session with unstarted work. Between its stops, session `s-other` moves one
  ticket to in-progress. 12 stops.
- Actual output: `PUSH` 12 times. The "continuations are spent" note never comes.
- Cause: `engine.mjs:187-210`. The board signature covers each ticket of each session. A
  change clears this session's counter.
- Effect: Codex and OpenCode have no host cap (`codex.mjs:6-8`, `keep-going.js:7-8`). With
  parallel sessions, the 6-push fuse does not hold. A session that asked the user a question
  (H2) stays trapped while the others work.
- Fix: build the signature only from tickets whose `session:` field names this session, plus
  tickets with no session. Or add a hard cap on pushes with no move by this session.

### Medium

#### M1. D017 and the engine disagree

- D017 (live in the index): "The stop hook blocks on unstarted work only. In-flight work gets
  a non-blocking reminder."
- Actual: own in-progress with no background job gets `decision: block` 6 times
  (`engine.mjs:344-349`, test "M1: own in-progress work with no background job is pushed").
  Own in-review with gates off also blocks.
- On Codex, Cursor and OpenCode the engine never sees a running subagent. The case that D017
  describes (a delegated build, the turn must end) is pushed 5 to 6 times there.
- Fix: supersede D017 with the M12 rule, or restore the rule in the engine. Do not leave both.

#### M2. The same push text repeats up to 6 times

- Input: todo work, board does not move, 8 stops.
- Actual: 6 identical 890-byte blocks, then the spent note, then silence.
- Cause: `engine.mjs:359-391`. `sayOnce` guards notes only. The push has a counter, not a key.
- D022: "A Stop hook says a thing once and then stays silent." The comment at
  `engine.mjs:123-125` states the same rule.
- Fix: after the first push for an item, send a one-line form ("F001 is still unblocked.
  goal done, ticket wait, or build it.") or lower the budget to 2 for an unchanged item.

#### M3. Any session's plain `next` lifts the user's pause

- Input: session A runs `./factory pause`. A stop by A is silent. Session B runs `./factory next`.
  A stops again.
- Actual: A gets the push for F001.
- Cause: `engine.mjs:144` reads one global file. The CLI removes it on each plain `next`.
- Agreement: "The pause belongs to the user and silences every session." The user's stop
  holds only until another working session asks for work.
- Fix: keep the pause for each session that was live when it was set, or let only the pausing
  session's `next` lift it for itself.

#### M4. The peek fallback runs a `next` that writes state

- Input: `next --peek` exits non-zero (a 10 second timeout under load, or an older CLI).
- Actual, with a shim that fails `--peek`: one stop wrote `.factory/state/last-next`, the
  count went to 2 on the next stop, and the shared `goal-done-session` marker of an OpenCode
  session was deleted. That OpenCode session was then pushed after its `goal done`.
- Cause: `engine.mjs:291`. The second call has no `--peek` and no `--session`.
- Fix: delete the fallback. Fail open (allow) when the peek fails.

#### M5. `tookWork` is true for read-only commands

- Input (Claude transcript, one Bash call each): `./factory next --peek --json`,
  `grep -rn 'factory next' AGENTS.md`, `cat docs.md # see ./factory ticket move usage`,
  `cd ../other-project && ./factory next`.
- Actual: push in each case. `./factory status`, `ticket list` and `help next` are silent.
- Cause: the regex at `claude.mjs:77`, `codex.mjs:42`, `cursor.mjs:54`, `keep-going.js:17`
  tests the whole command string.
- Effect: a research session in this repo, which greps for these words often, is pushed into
  board work. The engine comment at line 133 promises the opposite.
- Fix: match only when the command word is the factory launcher, and skip `--peek`.

#### M6. The Codex wiring fails outside a git root

- Input: the exact command of `.codex/hooks.json` in a project made by `factory create` (it has
  no `.git`), and in a project in a subfolder of a repo.
- Actual: `fatal: not a git repository`, then `Cannot find module '/.factory/hooks/codex.mjs'`,
  exit 1. In the subfolder case the path points at the repo root, exit 1.
- Cause: `.codex/hooks.json:9` uses `$(git rev-parse --show-toplevel)`.
- Effect: the stop hook never runs on Codex there, and each stop prints a hook error.
- Fix: resolve the root without git, for example walk up from `$PWD` to `.factory/hooks`.

#### M7. `board-commit` can commit `credentials.md`

- Input: repo with `core.hooksPath` not set (a project created before `git init`), then
  `git add -f .factory/credentials.md` or an old tracked copy, then one Stop.
- Actual: commit `board: F001 new` holds `.factory/credentials.md` with the secret.
- Cause: `board-commit.mjs:44` stages all of `.factory`, and line 68 commits it. The only guard
  is `.githooks/pre-commit`, which runs only with `core.hooksPath` set.
- Related: with the hook active and a tracked, changed `credentials.md`, each board commit is
  refused and reset. The board is then never committed again, with no message.
- Fix: add `:(exclude).factory/credentials.md` to the pathspec of the add and the commit.

#### M8. `context-recovery` gives a next step that belongs to another session

- Input: F001 in-progress under live session `s-other`, F002 in todo, compaction in `sess-a`.
- Actual: "Next: Finish what F001 is waiting on, then ./factory ticket move F001 in-review."
  `next --peek --session sess-a` returns F002.
- Cause: `context-recovery.mjs:154` calls `next` with no `--session`.
- Fix: pass `--session input.session_id`.

#### M9. Cursor frees tickets as "usage limit" on each error

- Input: Cursor stop with `status: "error"`.
- Actual: the ticket loses its session and gets "session sess-a hit its usage limit", with no
  reset time and no note.
- Cause: `cursor.mjs:36`. The payload does not name the error.
- Effect: a network or tool error hands the ticket on with a false reason.
- Fix: write "stopped on an error" in the note for this host.

### Low

- **L1. One-line wait message is not on every host.** The agreement says the stop hook shows
  "Waiting on <what>". Cursor and OpenCode drop it (`cursor.mjs:72-73`, `keep-going.js:63`).
  Codex has it for waits only. Fix: say so in `AGENTS.md`.
- **L2. Spent note goes to the user on Codex.** `codex.mjs:87-88` writes it as `systemMessage`.
  The agent does not get the instruction to report the remaining state.
- **L3. OpenCode frees no ticket at a usage limit** (`keep-going.js:22-24`). D126 is not met on
  this host. The agreement says OpenCode holds no ticket, so this is consistent but is a gap.
- **L4. Dead-session push does not say it is a takeover.** `next` returns `freedFrom: "s-other"`,
  but the hint is "Finish what F001 is waiting on". The push tells a session to finish work it
  never had. Cause is the CLI hint; the engine relays it (`engine.mjs:381-382`).
- **L5. `verify-reminder` is silent for a milestone that closes before the first Stop.**
  Input: session moves F001 to done and closes M1, then stops for the first time. Output:
  silent, and silent on the next stop. Cause: `verify-reminder.mjs:152-156` seeds the store
  with the closed milestone.
- **L6. `verify-reminder` wakes a session after `goal done`.** Output 443 bytes as
  `additionalContext`, once. It does not read the goal marker (only the pause, line 107).
- **L7. `cloud-guard` local false positives after the handoff.**
  `git commit -m "B001 fix; pkill no longer hangs"` and `git commit -m "F001 remove killall | pkill usage"`
  are denied. Cause: `cloud-guard.mjs:70` splits on `;` and `|` inside quotes, and
  `killsByName` uses those segments. A `guard:` pattern also matches `grep demo_db README.md`
  (line 109 tests the whole command).
- **L8. `cloud-guard` cloud false positives and gaps.** Denied: `rm -rf /tmp/build-123`,
  `npm run test -- truncate.test.js`, `echo 'never TRUNCATE here' >> README.md`, a heredoc that
  writes `DROP TABLE` into a file, `echo stage: production`, `--stage prod-preview`.
  Allowed: `cd /tmp && rm -rf x`, `bash -c 'rm -rf /'`, `env A=1 rm -rf /`, `find / -delete`,
  `git push origin +main`, `git reset --hard`, `git clean -fdx`, `vercel --prod`,
  `kubectl delete ns prod`, `DELETE FROM`. D134 says no cloud-guard change. Recorded only.
- **L9. The local deny list is not in the agreement.** `AGENTS.md` names the refusals for cloud
  mode only. After the handoff line, `cloud-guard.mjs:115-136` also denies `pkill`, `killall`
  and `guard:` matches in local mode. Only the `parallel-agents` skill names `pkill`.
- **L10. `board-commit` commits each file under `.factory` that git does not ignore.** The
  template ignores `png`, `jpg` and `pptx` only. `.factory/artifacts/film.mp4` went into a
  `board:` commit.
- **L11. `board-commit` unstages the user's own staged `.factory` files** when its commit
  fails (`board-commit.mjs:68`).
- **L12. Hooks throw when `.factory/state` cannot be written.** Exit 1 with a stack trace on
  Claude, Codex and Cursor. The OpenCode plugin throws from its event handler, and from its
  init when `engine.mjs` does not load (`keep-going.js:20`). No stop is blocked. Fix: wrap
  `decide` in try/catch and allow.
- **L13. `null` on stdin, a number as `cwd`, or `background_tasks: [null]`** gives exit 1
  with a stack trace in `claude.mjs`, `codex.mjs`, `cursor.mjs`. No stop is blocked.
- **L14. `context-recovery` shows an old agent record as in flight for ever.** A record from
  2026-08-01 with no `finished:` value is listed. No age limit (`context-recovery.mjs:91-105`).
  It also says nothing about a pause or the session's goal marker.
- **L15. `pre-commit` guards only the path at the repo root** and `--no-verify` passes it.
  Both are stated in the file. A project in a subfolder gets no `core.hooksPath` and no guard.
- **L16. A job's clock starts at the first Stop that sees it,** not at its start
  (`engine.mjs:248`). A shell that ran 29 minutes before the first stop gets 30 more.
- **L17. `findRoot` exists five times** (engine, cloud-guard, cloud-question, context-recovery,
  verify-reminder). D040 wants one copy of shared logic.

---

## 4. Failure safety

| Case | Result |
|---|---|
| Empty or malformed stdin | exit 0, silent, all hooks. `context-recovery` prints the board |
| stdin `null` | exit 1 with a stack trace in the three stop adapters (L13). Other hooks exit 0 |
| No `transcript_path`, or the file is missing | exit 0, silent |
| `cwd` with no `.factory` | exit 0, silent |
| `cli.mjs` missing, or `tickets/todo` missing | exit 0, silent |
| Garbage ticket file | `next` still answers. The push names the ticket |
| Duplicate ticket id | `next` exits with an error. The hook is silent, exit 0 |
| Corrupt state files | read as empty. Normal decision |
| `.factory/state` is a file or read-only | exit 1, stack trace, no block (L12) |
| `engine.mjs` has a syntax error | exit 1 in adapters. OpenCode plugin init throws |
| `node` not on PATH | exit 127, `node: command not found`. No block. `pre-push` skips |
| Session id with `/` or `..` | silent, nothing written |
| Slow hook | host timeouts: 20 s for each stop adapter, `verify-reminder` and `context-recovery`, 10 s for the two PreToolUse hooks, 60 s for `board-commit`. Cursor 20 s. Engine CLI calls: 10 s each, 2 at most |
| 81 MB transcript, 4000 tool calls | `claude.mjs` 134 ms, `codex.mjs` 142 ms, `cloud-guard` 70 ms |

No tested path gave exit code 2 or a block from a failure. All failures are fail-open.

---

## 5. Hook cost

| Hook | Event | How often | Bytes into the agent context |
|---|---|---|---|
| `claude.mjs` push | Stop | each early stop, 6 at most for each unmoved board | about 890 for each push (5.3 KB for 6) |
| spent note | Stop | once | about 290 |
| bg note | Stop | once for each board shape | about 330 |
| wait line | Stop | each stop | 0 (user only, about 110) |
| late-job push | Stop | once for each timeout of each job | about 280 |
| `verify-reminder` | Stop | once for each boundary | about 440 |
| `board-commit` | Stop | each stop | 0 |
| `cloud-guard` | each Bash call | deny only | 0, or 410-450 on a deny |
| `cloud-question` | each AskUserQuestion | cloud mode only | 366 |
| `context-recovery` | each compaction | each time | 589 on a small board. 9.7 KB on this repo's board, of which 8.5 KB is the memory index |
| `pre-push` | each push | stderr | about 400, not hook context |

Process cost for each Claude Code Stop: 3 node processes, 1 or 2 CLI calls, about 8 git calls.
Measured 130 to 300 ms in total on a small project.

---

## 6. Verified to work

- Empty board, a session that took no work, a subagent stop: silent on each host.
- `goal done` releases only its own session. The shared marker releases only OpenCode.
- Pause silences each session and each stop hook, and `verify-reminder` and the Lavish wait.
- A ticket that waits: the one-line message, singular and plural, with no wake-up.
- Another live session's ticket is not pushed. Free work behind it is pushed.
- Budget: 6 pushes then one hand-back on Claude, Codex and OpenCode. 4 plus the hand-back on
  Cursor, which equals the 5 of `loop_limit`.
- Job timeout: shell 30 minutes, subagent 60 minutes, one push, then the clock restarts.
- Usage limit: Claude `StopFailure` and Codex Stop free the ticket and write the reset time
  and the note. The freed ticket goes to another session with the hand-off hint. The limited
  session gets it back when nobody took it (D129).
- `claude.mjs` exits silent for a Cursor payload (`cursor_version`).
- Heartbeat: each Bash call under Claude, each stop under Codex and Cursor.
- The Codex adapter's `CommandExecution` rule matched a real rollout that ran `factory next`.
  The Cursor rule matched 15 real transcripts.
- `board-commit`: user's git identity, empty body, no signature. Staged code outside
  `.factory` stays staged and is not committed. `state/` and `credentials.md` stay out with the
  template `.gitignore`. Silent, exit 0 on a detached HEAD, mid-merge and a held `index.lock`.
  With `pre-commit` active, a forced `credentials.md` is refused and unstaged.
- `pre-commit` refuses a staged `.factory/credentials.md`. `commit-msg` warns and exits 0, and
  skips `board:` subjects. `pre-push` prints the pile and exits 0.
- `cloud-guard` is silent in local mode before the handoff. A user message that quotes the
  handoff line does not arm it. `cloud-question` is silent in local mode and writes the
  outbox in cloud mode.
- `verify-reminder`: silent on the first stop, speaks once at a milestone close, silent for a
  subagent and under a pause.
- No hook wrote outside `.factory/state` for a bad session id.

## 7. Not tested

- Live hosts. All runs used recorded or documented payload shapes, not a running Claude Code,
  Codex, cursor-agent or OpenCode.
- H5 candidate: OpenCode after a user abort. With a stub, `session.error`
  (`MessageAbortedError`) then `session.idle` gave a push. `keep-going.js:29-36` filters only
  rate-limit errors. If OpenCode raises `session.idle` after an abort, the user's stop is
  answered with a new prompt. This needs a live check.
- The claim in `claude.mjs:9-11` that Claude Code overrides a Stop hook after 8 continuations.
- Whether Codex shows `systemMessage` to the agent, and what Cursor does with the
  Claude-shaped output of `verify-reminder`, `cloud-guard` and `board-commit` that it runs
  from `.claude/settings.json`.
- `cursor-agent -p` and one-shot `opencode run`.
- The review-gates path (rows 18-19) and the target climb (rows 13-14) with real data.
- The Codex Lavish wait (`codex-lavish.mjs`) beyond a read of the code.
- Real timeouts of a hook under a loaded machine.
