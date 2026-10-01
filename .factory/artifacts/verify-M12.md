# Blind verification - M12

Method: drive the CLI and hooks in scratch projects under /private/tmp/m12v (p1-p6, u1-u3, mk, web). The Claude Code Stop hook is driven as the host does it: Stop JSON on stdin to `.factory/hooks/claude.mjs`, a JSONL transcript with a `./factory next` tool_use, and `background_tasks`. Driver: /private/tmp/m12v/bin/stop.sh. The web server ran on 127.0.0.1:18931 with HARNESS_USER_DATA in /private/tmp, and headless Chromium opened the pages.

## Verdict

| # | Line | Verdict |
|---|------|---------|
| 1 | Stop only when nothing in active milestones can be built | Holds, with one hole (1-A) |
| 2 | Reversible choice gets a default, no wait | Holds in text; CLI does not ask for a default (2-A) |
| 3 | status; one status line on an allowed stop | Holds, with gaps (3-A, 3-B) |
| 4 | No lost text under parallel writes, CRLF/CR; uninstall/init keep user files and hooks | Text: holds. Hooks: partly (4-A, 4-B, 4-C) |
| 5 | A project HTML file cannot reach the terminals | /files: holds. /preview: DOES NOT HOLD (5-A) |
| 6 | Secrets in credentials.md, gitignored, pre-commit refuses | Holds for `create`; not for `init` with existing hooks (4-B) |
| 7 | No model; load defaults; two-round limit; docs match CLI | Basic: holds. Marketing agreement lacks load defaults and the two-round line (7-A) |
| 8 | Full suite passes | Holds |

## Line 1 evidence
- Open todo, session ran next: `{"decision":"block","reason":"The board still has unblocked work: F001 ..."}`.
- Session that never ran next: exit 0, no output.
- F001 moved to done in a pushed turn: next stop pushes F002.
- `goal done` with F002 open in M1: `error: goal done is refused: F002 (todo) in M1 can still be built.` exit 2.
- `goal done` after M1 empty, M2 open: accepted; stop allowed.
- `goal continue` then `goal done`: refused for F003 in M2; stop pushes F003 (after a `next`).
- All tickets wait: `{"systemMessage":"Waiting on your answer: F003 - ...; F002 - .... No other action is needed."}`.
- Own in-progress: push "F002 is already in in-progress".
- Background job running: `{"systemMessage":"Waiting on background work: npm test run. No other action is needed."}`. After its 2 min timeout (clock moved back): push "has run past its timeout of 2 min". Shell without timeout: push at 30 min; subagent: push at 60 min, not at 31.
- Other session sX holds F001 in in-review, heartbeat fresh: sY stop allowed; `next --peek --session sY` -> "F001 is in review under another session, sX". Heartbeat mtime 31 min old: sY is pushed to finish F001. PreToolUse Bash hook (cloud-guard.mjs) refreshes the heartbeat.

### 1-A (medium) `goal continue` does not clear the goal-done marker
Repro (p2): F001 done in M1; `goal done "M1"`; `goal continue`; `ticket move F002 in-progress` (M2); stop hook -> exit 0, no output: the stop is allowed. In the same state `goal done x` is refused ("F002 (in-progress) in M2 can still be built"). Only a plain `./factory next` clears `goal-done-<session>`. AGENTS.md and harness-cli say only "run `./factory goal continue`" on "continue". This is the exact case "user said continue after a goal done".

## Line 2 evidence
- AGENTS.md "Questions and defaults", grill SKILL.md section 3, harness-cli SKILL.md line 106-109 and the push text ("Order, priority and reversible choices are not blockers: pick a default ... `ticket wait F001 "<question> - default: <what you do>"`") agree.
- Duplicate: `warning: F002 already waits on the same question. Ask it once: clear this wait, or block F003 on that ticket.` Case and trailing space ignored.
### 2-A (low) `ticket wait F004 "Which color for the button?"` (no default, a reversible choice) is accepted with no warning and no request for a default. Only `help ticket` says a wait names its default.

## Line 3 evidence
`./factory status` (p4, two done tickets with commit history 2 h and 4 h):
```
in progress:
  F003   c  - session sZ, last seen 0 min ago
open by milestone:
  M1     M1  2 open
  M2     M2  2 open
estimate: about 9 h for 3 open tickets (median 3 h per ticket over 2 done)
waiting on the user:
  F004   Need the domain name - default: use example.com
```
--json has the same data. Arithmetic correct (median 3 h x 3 open outside blocked/).
### 3-A (low) After the third background stop, the once-only note is said and every later background stop is allowed with no status line at all (4th stop and the stop after a timeout push: exit 0, empty). The user sees the line only for the first two stops.
### 3-B (low) "What runs" lists in-progress tickets only. A recorded `agent start builder1` and an active `pause` are not shown. In-review tickets held by a live session are not shown as running.

## Line 4 evidence
- 20 x (memory add + report + goal done) in parallel, 60 processes: all exit 0; 20 index lines, 20 entries, no duplicate ids, every memory text, report bullet and goal summary present.
- memory.md as CRLF, then as CR only: add works, index rebuilt (22 lines), all old text kept.
- Ticket file as CRLF: wait, move, checks, evidence all work; body kept.
- uninstall (u1, own AGENTS.md, CLAUDE.md, settings.json hooks, own skill, own .githooks/pre-commit, own .codex/hooks.json): refuses without --force; with --force all user files keep their content (settings.json semantically equal, only reformatted); harness .gitignore block stays behind.
### 4-A (low) progress.md with CRLF or CR line endings: each `report`/`goal done` prepends a second `# Progress` header and intro. After 3 reports on a CR file: 3 `# Progress` headers. Text is kept; structure breaks; file ends with mixed CR and LF.
### 4-B (medium) `init` leaves an existing `.githooks/pre-commit` alone, and leaves a foreign `core.hooksPath` (.husky) alone. Either way the credentials guard is not active, and init does not say so. Repro (u3): `git add -f .factory/credentials.md` with `SECRET=abc123`, commit succeeds. Same for an existing `.codex/hooks.json`: the Codex stop engine is not wired, only "left alone (already present)".
### 4-C (low) `init` on a repo with a hook in `.git/hooks/pre-commit` and no hooksPath sets `core.hooksPath -> .githooks`. The user's hook stops running while the harness is installed (u2: commit printed nothing; after uninstall, it ran again). No warning.

## Line 5 evidence
- `/files/<id>/evil.html`: `Content-Security-Policy: sandbox allow-scripts`, `X-Content-Type-Options: nosniff`. Without session 401. `..%2F` path 403.
- `/ws` upgrade: Origin `null` -> 403, Origin `http://evil.example` -> 403, same origin -> open, no Origin header -> open (needs the session cookie).
- Headless Chromium with a session: `/files/.../evil.html` -> title ERR (socket refused).
- App tests pass (see line 8).
### 5-A (HIGH) A project page through `/preview/<port>/` opens `/ws`
After the Browser tab is pointed at the project's dev server (`preview:navigate http://localhost:18932/evil.html`), `GET /preview/18932/evil.html` is served on the app's own origin with no sandbox CSP (headers: only the upstream ones plus `set-cookie: harness_preview`). Headless Chromium: `/preview/18932/evil.html -> OPEN`. The page holds a signed-in `/ws`, and the table has `terminal:open` and `terminal:write`. Any project HTML a dev server serves (or any script the project's dev server injects) can drive the terminals. Same for root-path requests that follow the `harness_preview` cookie.

## Line 6 evidence (create)
- `.gitignore:21:.factory/credentials.md`; plain `git add` refused by git.
- `git add -f` then commit: `pre-commit: refused. .factory/credentials.md holds secrets and never goes into git.` exit 1; the secret value is not in the output (grep count 0). `sub/.factory/credentials.md` commits (by design).
- AGENTS.md and grill agree: write a pasted secret on the user's word, never print it.

## Line 7 evidence
- No model named in basic AGENTS.md or skills ("The harness names no model"). Marketing skill content names products only.
- Basic AGENTS.md "Machine load": nice, capped workers, one heavy check, full suite at a boundary, clean-up. "limit of two proof-fix rounds"; verify SKILL.md: "at most two proof-fix rounds. Do not start a third."
- Every `./factory` command and flag in AGENTS.md and the skills (basic and marketing) exists: memory add/show/supersede/list/index/migrate, ticket new/move/wait/own/checks/evidence/renumber, report --ticket, goal done/continue, verify run --label, ticket checks --receipt, next --json, milestone new/show/list/evidence, skills list/sync, status, pause, update, init, help.
### 7-A (medium) The marketing template's AGENTS.md has no "Machine load" section and no two-round proof line (sections: Instruction priority ... Skills; grep for nice/heavy/worker/proof: nothing). Its verify skill has the two-round limit.
### 7-B (low) `factory verify run` does not follow the agreement's load default: a check reports `ps -o ni=` = 0 (no nice), only caffeinate.

## Line 8 evidence
- `node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs`: tests 523, pass 523, fail 0, exit 0.
- madhoobing-harness-ui `npm run typecheck`: exit 0. `npx vitest run`: 23 files, 116 tests passed, exit 0.

## Other observations
- `uninstall` without --force prints the plan and exits 0 (a refusal with exit 0).
- The working tree of this repo has ~100 uncommitted deletions under madhoobing-harness-ui/ (its AGENTS.md, CLAUDE.md, factory, .claude/, .factory/). Present at the start of this session.
- The harness repo's own root AGENTS.md is older than the shipped one: no "Questions and defaults", no "Machine load", and it says not to read or write `.factory/credentials.md`, which contradicts the shipped rule.
