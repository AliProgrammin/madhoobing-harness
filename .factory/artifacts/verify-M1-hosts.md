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

(see below - filled in as each live run finishes)
