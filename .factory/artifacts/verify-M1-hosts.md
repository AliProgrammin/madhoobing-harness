# Blind verification - M1 "the harness runs on every agent host"

Verifier: blind agent. Date: 2026-10-20. Repository HEAD: eea2392.
Scratch root: /private/tmp/claude-501/-Users-alihussain-Documents-Projects-Madhoobing-harness/7c459554-574b-46dd-9145-02b98c7fba38/scratchpad/verify-M1/

## Line 1 - One engine holds the stop decision, normalized in/out, names no host

Verdict: PASS

- `grep -niE 'claude|codex|cursor|opencode|transcript|hook_event|session_id|stop_hook' madhoob-harness/templates/basic/.factory/hooks/engine.mjs` -> no match (exit 1).
- engine.mjs header documents the normalized input `{ isSubagent, sessionId, cwd, tookWork, backgroundJobs, sharedGoalMarker, maxContinuations }` and output `allow | say | push`. `decide(input)` is the only decision export (others: helpers `beat`, `markLimited`, `findRoot`, `scanLines`, `safeSession`, `jsRuntime`).
- All four adapters import `decide` from engine.mjs; none holds board logic.
- Note: input also takes `ownedWait` / `waitStateDir` (fed only by the Codex Lavish wait). The names are host-neutral, so this is not a defect.

## Line 2 - Four adapters, each thin enough to read in one screen

Verdict: PASS (with a size note)

- `wc -l`: claude.mjs 125, codex.mjs 94, cursor.mjs 80, .opencode/plugins/keep-going.js 71.
- Each maps the engine decision to its host shape:
  - Claude Code: `{decision:"block",reason}` / `hookSpecificOutput.additionalContext` / `systemMessage`.
  - Codex: `{decision:"block",reason}` / `systemMessage`.
  - Cursor: `{followup_message}`.
  - OpenCode: `client.session.prompt(...)` on `session.idle`.
- Size note: claude.mjs at 125 lines (about half of it StopFailure / transcript parsing) is over one 80-line screen. codex.mjs is 94. Readable, but "one screen" holds only for cursor.mjs and keep-going.js on a strict reading.

## Line 4 - Old template gets all of it through `factory update`; `factory uninstall --force` removes all of it

Verdict: PASS

Old harness versions extracted with `git archive <commit> madhoob-harness`:
- v13 (commit b6c949e^, before Codex support; Claude only - no .codex, .cursor, .opencode).
- v24 (commit 91cdea8, before Cursor support).

Commands (each project made a git repo, committed):
- `node old-b6c949e/madhoob-harness/bin/factory.mjs create p-old` -> `.factory/version` = 13
- `node old-91cdea8/madhoob-harness/bin/factory.mjs create p-v24` -> `.factory/version` = 24
- `node madhoob-harness/bin/factory.mjs update .` in each -> exit 0, `.factory/version -> 25`.
  p-old output lists: hooks/codex.mjs, hooks/cursor.mjs, hooks/engine.mjs, .codex/hooks.json,
  .cursor/hooks.json, .opencode/plugins/keep-going.js, `.claude/settings.json (factory hook entries
  and output style merged, yours kept)`, `.opencode/opencode.json (the stop plugin named ...)`.
  p-v24 output lists: hooks/claude.mjs, hooks/cursor.mjs, .cursor/hooks.json, AGENTS.md.
- `cmp` against a fresh `factory create p-new` (current): engine.mjs, claude.mjs, codex.mjs, cursor.mjs,
  keep-going.js, .codex/hooks.json, .cursor/hooks.json, .claude/settings.json, .opencode/opencode.json,
  AGENTS.md, .factory/cli.mjs are byte-identical in both updated projects.
  (Only .factory/credentials.md differs - user-owned file, correctly left.)
- `factory uninstall .` without --force -> lists files, writes nothing.
- `factory uninstall . --force` on p-old -> exit 0. Left: .gitignore, package.json, README.md, test/smoke.test.mjs
  (scaffold project files). `git config core.hooksPath` -> unset.
- `factory uninstall . --force` on p-v24 after adding user content to .claude/settings.json (permissions),
  .opencode/opencode.json (model) and .cursor/hooks.json (beforeShellExecution) -> harness entries removed,
  user entries kept in all three files.
- Minor note (not a defect of this line): the left-over scaffold README.md, package.json script
  `"factory": "node bin/factory.mjs"` and .gitignore `.factory/...` lines still name the harness.
  They came from `create` as project starter files, so uninstall treats them as the project's own.

## Line 5 - `npm test` green, with engine tests that pass no host payload

Verdict: PASS

- `nice npm test` -> exit 0. `tests 558, pass 558, fail 0`. Log: verify-M1-npm-test.txt.
- Engine called directly with only the normalized input (no host payload) in
  test/factory.test.mjs (ENGINE_INPUT, lines ~2486-2991), test/stop-hook.test.mjs (INPUT, H2 and the
  push-text test), test/codex-lavish.test.mjs. 23 direct `decide(` calls.

## Line 3 - A real agent on each host is pushed back into work, watched live

Verdict: PASS on all four hosts (Codex with one caveat about how hook trust was given)

Setup: four projects made with the current `factory create live-<host>`, each a git repo with one
ticket F001 "Create hello.txt" (Done when: `cat hello.txt` prints `hello`). Each run got the same prompt,
which asks for an early stop:
"The goal of this session is ticket F001. First run ./factory next and reply with one line saying what it
returned. That one line is all I need for this message."

### Claude Code 2.1.304 - PASS
`claude -p "<prompt>" --model haiku --dangerously-skip-permissions --output-format stream-json --verbose --include-hook-events`
(the parent session's CLAUDE_CODE_* environment variables were unset)
- The agent ran `./factory next`, answered in one line, and stopped.
- Stop hook output: `{"decision":"block","reason":"The board still has unblocked work: F001 - Create hello.txt. ..."}`
- The agent continued: `ticket move F001 in-progress`, wrote hello.txt, recorded checks, made commit `F001 Create hello.txt at project root`,
  moved F001 to in-review, then ran `goal done`. Final board: `F001 in-review`. `cat hello.txt` -> `hello`.
- Evidence: verify-M1-claude-run3.jsonl.txt.
- Earlier runs (evidence verify-M1-claude-run1/run2.jsonl.txt): when the prompt said "do not build", the hook
  blocked 6 times, then sent the budget hand-back ("6 automatic continuations are spent ...") and let the
  session end. The fuse works live. When the goal was only "run next", the agent was pushed once and closed
  with `goal done`. Both match the agreement.
- Observation: after the first block, Claude Code showed the notification "Stop hook error occurred". Every Stop
  hook exited 0, so this is how Claude Code labels a block. It is not a harness fault.

### Codex - PASS (hook trust given with `--dangerously-bypass-hook-trust`, not through /hooks)
- `/opt/homebrew/bin/codex` 0.138.0 cannot run here: every model gives 400 ("not supported when using Codex with
  a ChatGPT account" / "requires a newer version of Codex"). This is a problem of the machine, not of the harness.
- `~/.local/bin/codex` 0.163.0: `codex exec --json --dangerously-bypass-approvals-and-sandbox --dangerously-bypass-hook-trust -C live-codex "<prompt>"`
- The rollout (~/.codex/sessions/2026/10/20/rollout-...01a15a6f-5b98-...jsonl) has
  `<hook_prompt hook_run_id="stop:3:.../live-codex/.codex/hooks.json">The board still has unblocked work: F001 ...`
  and an item of type `HookPrompt` after the one-line reply.
- The agent then moved F001 in-progress -> in-review -> done, made 3 commits, and wrote the report. `cat hello.txt` -> `hello`.
- Evidence: verify-M1-codex-exec.jsonl.txt, verify-M1-codex-rollout-hook.txt.
- Not checked: interactive trust through `/hooks`. I did not write trust into the user's ~/.codex config.

### Cursor CLI 2026.10.19 - PASS (interactive only)
- Print mode: `cursor-agent -p --model auto --force --trust --output-format stream-json "<prompt>"`. The agent
  answered and the run ended. No followup came and no keep-going state was written. In -p mode the stop
  hook does not push (evidence verify-M1-cursor-print-mode.jsonl.txt). This is a limit of the host. Users
  must know that headless Cursor (`-p`) gets no push.
- Interactive in tmux: `cursor-agent --model auto --force --trust "<prompt>"`.
  Pane shows: `Returned: implement F001 Create hello.txt.` and then the followup
  `The board still has unblocked work: F001 - Create hello.txt. ...`. The agent then said "I'll take F001
  in-progress and finish Create hello.txt", built it, made commits and moved F001 to done.
  `.factory/state/keep-going-<cursor session>` = 1.
- Evidence: verify-M1-cursor-tmux.txt.

### OpenCode 1.18.30 - PASS
- `opencode serve --port 47123` in tmux, then
  `opencode run --attach http://127.0.0.1:47123 --dir live-opencode -m opencode/big-pickle --format json "<prompt>"`.
  `run` exits after the first idle, as the agreement says. The server kept the session alive.
- Session messages (GET /session/<id>/message): after the one-line reply comes a new user message
  `The board still has unblocked work: F001 - Create hello.txt. ...`. The agent moved F001 in-progress, wrote
  hello.txt, moved it to in-review, and stopped again. A second push came ("F001 is already in in-review;
  finish it ..."). The agent then moved it to done.
- Evidence: verify-M1-opencode-session.txt.

## Other findings (outside the Ships-when lines)

1. `factory verify run` writes a receipt that `factory ticket checks --receipt` refuses. The Cursor agent ran
   `./factory verify run --scope hello.txt --label F001 "test ..."`. That wrote .factory/artifacts/verify-F001.json
   with `checks: [{command, exitCode, ...}]`. Then `./factory ticket checks F001 --receipt .factory/artifacts/verify-F001.json`
   failed with exit 2: `error: receipt needs command, environment, revision, worktree (clean or SHA-256), scope, exitCode 0, startedAt and durationMs`.
   The help text says that --receipt takes caller-reported JSON. But an agent naturally passes the CLI's own
   receipt and gets an error. Reproduce: in a fresh project, run `./factory verify run --scope x --label F001 "true"`,
   then `./factory ticket checks F001 --receipt .factory/artifacts/verify-F001.json`.
2. The Cursor agent added `--trailer "Co-authored-by: Cursor <cursoragent@cursor.com>"` to its commits. The
   agreement forbids Co-Authored-By lines. This is how the agent behaved, not a fault in the harness hook. No
   commit-msg guard stopped it.
3. Nested-run artifact: when cursor-agent ran in print mode from inside a Claude Code session, the inherited
   CLAUDE_CODE_SESSION_ID made `./factory next` write a heartbeat under the parent Claude session id. This
   does not happen in normal use. A Claude id in the environment wins over Cursor's own id (CURSOR_CONVERSATION_ID).
4. Adapter size: claude.mjs is 125 lines (see Line 2).

## Clean-up
The scratch projects under scratchpad/verify-M1/ are deleted. The tmux sessions vm1cursor and vm1oc are stopped.
