# Independent Blind Verification Report: M29 (Harness v96)

- **Date:** 2026-12-05
- **Target:** `/Users/alihussain/Documents/Projects/Madhoobing-harness` (`.factory/version` = `96`)
- **Mode:** Independent blind verification (no tickets, plans, or git commit messages/diffs read)
- **Overall Verdict:** **FAIL** (6 of 7 criteria PASS; 1 real security boundary defect found in Criterion 7)

---

## Summary Table

| # | Criterion | Verdict | Key Evidence |
|---|-----------|---------|--------------|
| 1 | Release guardrails and fail-closed app install | **PASS** | `npm run test:guards` 4/4 pass (exit 0); `release.mjs --check` ok (exit 0); `--check-guards` detects guard files (exit 0); `build-install-app.mjs --dry-run` + temp-target fail-closed tests pass |
| 2 | Single-process Claude Code Stop hook | **PASS** | Fresh project registers 1 Stop hook (`stop-runner.mjs`); silent stop commits `.factory/` with empty stdout; active block and boundary `verify-reminder` emit valid single JSON; `verify-reminder.mjs --push` exits 0 with stderr note |
| 3 | Lean default skills pack and clean migration | **PASS** | Default `create` installs 8 core skills; `--with` and `skills enable` add optional skills; `update` retires unmodified old PM skills and keeps edited copies; D109 clean; `templates/basic/AGENTS.md` = 7,995 bytes; `simple-english/lint.mjs` 0 issues |
| 4 | Gated Architecture check and release-readiness skill | **PASS** | `grilling/SKILL.md` has gated 5-item Architecture check; `release-readiness/SKILL.md` has gated 4-item checklist; both match app bundle byte-for-byte |
| 5 | OpenCode and Codex guard and compaction parity | **PASS** | OpenCode plugin and Codex hooks enforce guards and compaction recovery; Claude Code envelopes intact and bounded under 6,000 bytes (5,832 B under stress); `host-parity.test.mjs` 8/8 pass |
| 6 | CLI domain modules | **PASS** | 16 sequentially numbered modules (`01-` to `16-`), 0 patch-stack suffixes, max 1,457 lines (<= 1,500), `build-cli.mjs --check` exits 0 |
| 7 | Security and boundary check | **FAIL** | Real guard-bypass bug in `guard-engine.mjs` `parseShell()` -> `close()`: 4 sequential `$(...)` substitutions bypass `pkill`, `checks: remote`, `plannotator`, and heredoc guards on Claude Code, Codex, and OpenCode |

---

## Detailed Criterion Verdicts

### 1. Release guardrails and fail-closed app install - **PASS**

- **Command:** `cd madhoob-harness && nice npm run test:guards`
  - **Exit code:** `0`
  - **Observed output:** 4/4 tests passed in 26.1s:
    - `128-case board-state matrix: stop hook never hangs and respects free work vs waits vs pause` (16.3s)
    - `20 seeded random boards: next and stop hook stay fast, consistent, and deadlock-free` (9.2s)
    - `release.mjs --check-guards reports guard changes clearly` (0.25s)
    - `build-install-app.mjs is fail-closed: failed check never touches target, all-green installs` (0.05s)
- **Command:** `node madhoob-harness/scripts/release.mjs --check`
  - **Exit code:** `0`
  - **Observed output:** `release check: ok`
- **Command:** `node madhoob-harness/scripts/release.mjs --check-guards`
  - **Exit code:** `0`
  - **Observed output:** Listed 17 guard files across `madhoob-harness/src/` (memory, questions, review-login), `.claude/settings.json`, `.codex/hooks.json`, `.opencode/plugins/keep-going.js`, and `.factory/hooks/`, and printed:
    - `guard change: an independent check must pass before the roll-out`
    - `run: cd madhoob-harness && nice npm run test:guards`
- **Command:** `node scripts/build-install-app.mjs --dry-run`
  - **Exit code:** `0`
  - **Observed output:** Printed the 4-step plan (`sync:harness`, `typecheck`, `test`, `dist`) and install target `/Applications/Harness.app` without modifying `/Applications/Harness.app`.
- **Independent fail-closed test:** Imported `runBuildAndInstall` against an isolated temp target (`Harness.app` containing `SENTINEL.txt = "original-app"`):
  - Failed step (exit 2): stopped immediately, skipped later steps, returned `ok: false, installed: false`, left target untouched (`original-app`).
  - Missing built bundle: returned `ok: false, installed: false, failedStep: "locate-built-app"`, left target untouched.
  - All steps exit 0 with valid built bundle: atomically replaced target (`new-app`) and removed all `.Harness.app.staging-*` and `.Harness.app.old-*` directories.

---

### 2. Single-process Claude Code Stop hook - **PASS**

- **Registration check:** Created a fresh temp project via `node madhoob-harness/bin/factory.mjs create <tmp>/proj-stop-2`.
  - `.claude/settings.json` contains `hooks.Stop` with length `1` and 1 hook command: `node "${CLAUDE_PROJECT_DIR}/.factory/hooks/stop-runner.mjs"` (timeout 60s).
- **Live execution checks (single Stop stdin payload):**
  - **Silent stop (no work taken):** Modified `.factory/memory.md` and created untracked `scratch.js`. Ran `stop-runner.mjs` with empty transcript. Exit code `0`; stdout was strictly empty (`""`); `.factory/memory.md` was committed on git (`board: ...`); `scratch.js` remained untracked.
  - **Active work push:** Created milestone `M1` and ticket `F001`, wrote a transcript containing `./factory next`, dirtied `.factory/memory.md`, ran `stop-runner.mjs`. Exit code `0`; `.factory/memory.md` was committed; stdout parsed as single valid JSON with `decision: "block"` mentioning `F001`.
  - **Boundary `verify-reminder` merge:** Added and committed `src/widget.mjs`, moved `F001` to `done` (closing `M1`), marked changes reported, dirtied `.factory/memory.md`, ran `stop-runner.mjs` with transcript recording the ticket move. Exit code `0`; `.factory/memory.md` was committed; stdout parsed as single valid JSON `{ "hookSpecificOutput": { "hookEventName": "Stop", "additionalContext": "M1 closed. ... Verify that pile ..." } }`.
  - **Merge unit checks:** Verified `mergeStopOutputs` merges `verifyText` cleanly onto both `{ decision: "block", reason }` and `{ hookSpecificOutput: { hookEventName: "Stop", additionalContext } }` into one valid JSON object.
- **Direct CLI check:** `node .factory/hooks/verify-reminder.mjs --push` in the temp git repo exited `0`, wrote nothing to stdout, and wrote the push reminder (`Pushing. ... Verify that pile ...`) to stderr.

---

### 3. Lean default skills pack and clean migration - **PASS**

- **Default 8 core skills:** Fresh `factory create <tmp>/proj-default` installed exactly 8 folders under `.claude/skills/`:
  - `grilling`, `impeccable`, `lint-practices`, `product-discovery`, `release-readiness`, `session-review`, `spec`, `verify`.
  - Optional/niche skills (`install-anti-slop`, `migrate-oxlint-config`, `database-migrations`, `parallel-agents`, `security-check`, `browser-qa`, `adopt`, `simple-english`, `harness-cli`, `unslop`, `judge`, `red-team-review`, `retro`, `review-gates`) were not installed.
- **Opt-in enablement:**
  - `factory create <tmp>/proj-with --with database-migrations,install-anti-slop` exited `0` and installed 10 skills (8 core + 2 requested).
  - `factory skills enable migrate-oxlint-config --project <tmp>/proj-with` exited `0` and added `migrate-oxlint-config` (11 total).
- **Migration on older project:** `node --import ./test/setup.mjs --test test/vnext-c044-f112.test.mjs` passed (exit `0`):
  - `factory update --dry-run` planned retirement for all 9 unmodified old PM skills (`create-prd`, `customer-journey-map`, `identify-assumptions-existing`, `identify-assumptions-new`, `job-stories`, `opportunity-solution-tree`, `prioritize-assumptions`, `prioritize-features`, `value-proposition`), kept the user-edited `user-stories` copy, and planned installs for `product-discovery` and `spec`.
  - `factory update` removed the 9 unmodified folders, preserved edited `user-stories/SKILL.md`, installed `product-discovery` and `spec`, and left optional skills off.
- **D109 (no model names in shipped files):**
  - `test/agreement.test.mjs` (`D109: no model name in the rules, skills or hooks the harness ships`) passed (exit `0`).
  - Full scan of `madhoob-harness/templates/basic/` found 0 model names in harness-authored rules, skills, or hooks. The only regex matches in the template tree are `.gemini/settings.json` and `.gemini/**` (Gemini CLI directory paths) inside verbatim vendored upstream skills (`impeccable/reference/hooks.md` and `install-anti-slop/SKILL.md`).
- **`AGENTS.md` size:**
  - `madhoob-harness/templates/basic/AGENTS.md`: **7,995 bytes** (`<= 8,000` bytes).
  - Rendered `AGENTS.md` in a freshly created project (including the rendered 8-skill menu inside `<!-- factory:skills -->`): 8,898 bytes.
- **STE lint on new skills:**
  - `node madhoob-harness/templates/basic/.claude/skills/simple-english/lint.mjs` on `product-discovery/SKILL.md`, `spec/SKILL.md`, and `release-readiness/SKILL.md` exited `0` with 0 automated issues on all 3 files.

---

### 4. Gated Architecture check and release-readiness skill - **PASS**

- **`grilling/SKILL.md` (lines 61-72):** Contains `## One-page architecture check` explicitly gated ("Run this check only for new projects, new services, or major architecture changes. Skip it for small features and bug fixes.") with all 5 items:
  1. Data model and storage ownership
  2. Auth, roles, and tenant boundaries
  3. API and event contracts
  4. Failure modes and recovery
  5. Scale, latency, and cost limits
- **`release-readiness/SKILL.md` (lines 1-41):** Explicitly gated ("Run this one-page check only before a production deploy or a high-risk release. Skip it for normal tickets, local work, and low-risk changes.") with all 4 items:
  1. Environment variables and secrets
  2. Migration and rollback safety
  3. Health check and smoke path
  4. Error logging and alerts
- **Bundle and created-project parity:** Both files match their copies in freshly created projects and in `madhoobing-harness-ui/resources/harness/templates/basic/.claude/skills/` byte-for-byte.
- **Test suite:** `test/sdlc-gates.test.mjs` passed 3/3 (exit `0`).

---

### 5. OpenCode and Codex guard and compaction parity - **PASS**

- Created a fresh temp project with `node madhoob-harness/bin/factory.mjs create <tmp>/proj-hosts --hosts opencode,codex` and added `checks: remote` to `.factory/config`.
- **OpenCode (`.opencode/plugins/keep-going.js`):**
  - Imported `KeepGoing` and called `tool.execute.before`: threw errors blocking `pkill -f node`, `cat <<EOF\n$(id)\nEOF`, and `npm test` (under `checks: remote`); allowed `git status`.
  - Called `experimental.session.compacting`: pushed board recovery text containing `The board:` into `output.context` (< 6,000 bytes).
- **Codex (`.codex/hooks.json`, `codex-guard.mjs`, `codex-recovery.mjs`):**
  - `.codex/hooks.json` wires `PreToolUse` -> `codex-guard.mjs`, `SessionStart` -> `codex-recovery.mjs`, and `Stop` -> `codex.mjs`.
  - Direct stdin execution of `codex-guard.mjs` exited `0` and returned valid JSON (`decision: "block"`, `reason`, `hookSpecificOutput.permissionDecision: "deny"`) for `pkill -f node`, heredoc with `$(id)`, and `npm test` (under `checks: remote`), and returned empty stdout for `git status`.
  - Direct stdin execution of `codex-recovery.mjs` with `source: "compact"` exited `0` and returned valid `SessionStart` JSON (< 6,000 bytes) containing `The board:`.
- **Claude Code (`cloud-guard.mjs`, `context-recovery.mjs`):**
  - `cloud-guard.mjs` exited `0` and emitted the exact Claude Code `PreToolUse` envelope (`{ "hookSpecificOutput": { "hookEventName": "PreToolUse", "permissionDecision": "deny", "permissionDecisionReason": "..." } }`, no extra top-level keys) on blocked commands, and empty stdout on `git status`.
  - `context-recovery.mjs` under a stress test (60 memory entries + 25 in-flight agents with long briefs) exited `0`, emitted the exact `SessionStart` envelope, and stayed at **5,832 bytes** (`< 6,000` bytes).
- **Test suite:** `test/host-parity.test.mjs` passed 8/8 (exit `0`).
- **Note:** All three hosts share `guard-engine.mjs`, so the `close()` bypass defect reported under Criterion 7 affects all three hosts equally.

---

### 6. CLI domain modules - **PASS**

- `madhoob-harness/src/` contains exactly 16 sequentially numbered domain modules (`01-core-constants.mjs` through `16-cli-dispatch.mjs`) with 0 patch-stack letter-suffix files (`05b`, `09b`-`09h`, `10b` are absent).
- Line counts range from 438 lines (`01-core-constants.mjs`) to 1,457 lines (`11-questions.mjs`); every module is `<= 1,500` lines.
- **Command:** `node madhoob-harness/scripts/build-cli.mjs --check`
  - **Exit code:** `0`
  - **Observed output:** `build-cli check: ok (16 modules, max 1457 lines)`

---

### 7. Security and boundary check - **FAIL**

Audited `guard-engine.mjs`, `stop-runner.mjs` (plus `claude.mjs`, `board-commit.mjs`, `verify-reminder.mjs`), `codex-guard.mjs`, `build-install-app.mjs`, and `release.mjs`.

#### Real Defect (Blocking)

- **Defect 1: `parseShell()` off-by-one in `close()` allows command-guard bypass after 4 sequential `$(...)` substitutions**
  - **File:** `madhoob-harness/templates/basic/.factory/hooks/guard-engine.mjs` (lines 53-64 and 78-85)
  - **Actor:** Any agent running on Claude Code (`cloud-guard.mjs`), Codex (`codex-guard.mjs`), or OpenCode (`.opencode/plugins/keep-going.js`)
  - **Root cause:** At line 79, `const start = c === "`" ? i : i + 1;` sets `start` to the index of `"("` inside `$(...)`, and calls `close(start)`. Inside `close(i)` (line 58), `let open = 0;` starts looping at `j = i + 1`, skipping the opening `"("`. When the matching `")"` is reached, `--open` becomes `-1` (never `0`), so `close(start)` always returns `text.length`. Every sequential `$(...)` therefore swallows the remainder of the shell line into `inner` and consumes 1 level of recursion depth (`depth < 3`). Once a shell line contains 4 sequential `$(...)` command substitutions, recursion stops and every command and heredoc after the 4th substitution is never parsed or checked.
  - **Exact reproduction steps:**
    1. Create a harness project (`node madhoob-harness/bin/factory.mjs create <dir> --hosts opencode,codex`) and add `checks: remote` to `.factory/config`.
    2. Pass `{"cwd":"<dir>","session_id":"s1","tool_name":"Bash","tool_input":{"command":"a=$(echo 1); b=$(echo 2); c=$(echo 3); d=$(echo 4); pkill -f node"}}` to `cloud-guard.mjs` on stdin.
       - **Observed:** Exit code `0`, stdout `""` (allowed).
    3. Pass `{"cwd":"<dir>","session_id":"s1","tool_name":"Bash","tool_input":{"command":"a=$(echo 1); b=$(echo 2); c=$(echo 3); d=$(echo 4); npm test"}}` to `codex-guard.mjs` on stdin.
       - **Observed:** Exit code `0`, stdout `""` (allowed).
    4. Call OpenCode plugin `tool.execute.before({ tool: "bash", sessionID: "s1" }, { args: { command: "a=$(echo 1); b=$(echo 2); c=$(echo 3); d=$(echo 4); pkill -f node" } })`.
       - **Observed:** Resolved without throwing (`blocked = false`).
    5. Call `evaluateGuard` with `command: "a=$(echo 1); b=$(echo 2); c=$(echo 3); d=$(echo 4)\ncat <<EOF\n$(whoami)\nEOF"`.
       - **Observed:** `{ allowed: true }`.
  - **Fix:** Change `let open = 0;` on line 58 of `guard-engine.mjs` to `let open = 1;`. Add regression tests for 4+ sequential `$(...)` substitutions followed by `pkill -f`, `npm test` (`checks: remote`), and a `<<EOF` heredoc with `$(...)`.

#### Other Security Checks (Clean)

- **Shell injection:** All child-process invocations in `stop-runner.mjs`, `board-commit.mjs`, `verify-reminder.mjs`, `codex-guard.mjs`, `build-install-app.mjs`, and `release.mjs` use `spawnSync` or `execFileSync` with argv arrays and no shell interpolation.
- **Path traversal:** `safeSession` enforces `/^[\w.:-]+$/` and rejects `..` before writing heartbeat, stop-state, or verify-reminder files under `.factory/state/`. `build-install-app.mjs` stages and backs up only inside `path.dirname(target)`.
- **Secret leakage:** `board-commit.mjs` explicitly excludes `.factory/credentials.md` (`:(exclude).factory/credentials.md`). None of the audited hooks or scripts read or print `.factory/credentials.md`.
- **Lock deadlocks:** `build-install-app.mjs` and `release.mjs` hold no persistent locks; `stop-runner.mjs` wraps each stage in `try/catch` and `board-commit.mjs` restores `process.chdir` in `finally` and unstages its paths if `git commit` fails.

---

## Parked Polish Items (Non-Blocking)

1. **`board-commit.mjs` missing `spawnSync` timeout:** `madhoob-harness/templates/basic/.factory/hooks/board-commit.mjs` line 32 calls `spawnSync("git", a, { encoding: "utf8" })` without a `timeout`. Because `stop-runner.mjs` runs `runBoardCommit(input)` before writing `claudeOut` to stdout, a slow or hung git hook could stall `stop-runner.mjs` until Claude Code's 60s Stop hook timeout kills the process and drops the stop decision. Adding `timeout: 15_000` (matching `verify-reminder.mjs` and `engine.mjs`) prevents this.
2. **`build-install-app.mjs` missing `--target` argument fallback:** `scripts/build-install-app.mjs` line 121 silently falls back to `/Applications/Harness.app` if `--target` is passed with no following value. Failing closed with exit code 2 is safer.
3. **`release.mjs` `--base` git flag boundary:** `madhoob-harness/scripts/release.mjs` line 213 passes `${base}..HEAD` to `git diff --name-only` without rejecting a `base` starting with `-`. Rejecting leading `-` avoids git option injection on `--base`.
4. **`guard-engine.mjs` `removesOutside()` in cloud mode:** `cd /outside && rm -rf relative` evaluates `relative` against initial `workDir` instead of tracking `cd` across command segments.

---

## Checks Executed

| Command | Exit Code | Environment |
|---------|-----------|-------------|
| `cd madhoob-harness && nice npm run test:guards` | `0` | Local macOS |
| `node madhoob-harness/scripts/release.mjs --check` | `0` | Local macOS |
| `node madhoob-harness/scripts/release.mjs --check-guards` | `0` | Local macOS |
| `node scripts/build-install-app.mjs --dry-run` | `0` | Local macOS |
| `node madhoob-harness/scripts/build-cli.mjs --check` | `0` | Local macOS |
| `node madhoob-harness/templates/basic/.claude/skills/simple-english/lint.mjs ...` (3 new skills) | `0` | Local macOS |
| `cd madhoob-harness && nice node --import ./test/setup.mjs --test test/vnext-c044-f112.test.mjs test/host-parity.test.mjs test/sdlc-gates.test.mjs test/stop-hook.test.mjs test/agreement.test.mjs test/release.test.mjs` | `0` (81/81 pass) | Local macOS |
| Independent end-to-end verification script (`verify-m29.mjs`, temp projects cleaned up) | `0` (7/7 pass) | Local macOS |
| Adversarial guard probe (`adv-guard.mjs` + `repro-close-bug.mjs`, temp dir cleaned up) | `0` (reproduced Defect 1 on all 3 hosts) | Local macOS |

**Not checked:** Full `madhoobing-harness-ui` Electron packaging and real install to `/Applications/Harness.app` (explicitly prohibited to avoid modifying `/Applications/Harness.app`), and live interactive host sessions in Claude Code, OpenCode, or Codex binaries.
