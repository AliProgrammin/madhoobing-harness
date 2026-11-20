# Blind Verification - M23

Date: 2026-11-20
Scope: End-to-end blind check of runnable software in `/Users/alihussain/Documents/Projects/Madhoobing-harness` using temporary scratch project `/tmp/verify-m23-proj` (removed after checks).

## Summary

- 1. Fresh project creation and slim agreement: **HOLDS** (note: rendered `AGENTS.md` after `factory create` grows past 8,000 bytes and has 1 lint hit from the injected skills block; see details)
- 2. Lean tasks and auto What Changed feed: **HOLDS**
- 3. Hooks (compaction cap and safe heredoc / pkill guard): **HOLDS**
- 4. Built-in Harness Plannotator (`./factory review` and `./factory diagram`): **HOLDS**
- 5. Modular CLI and clean release: **HOLDS**
- 6. Global Claude safety hook (`~/.claude/hooks/block-rm-var.py`): **HOLDS**

## Detailed Evidence

### 1. Fresh project creation and slim agreement - HOLDS

- Command: `node madhoob-harness/bin/factory.mjs create /tmp/verify-m23-proj`
  - Exit code: `0`. Created `/tmp/verify-m23-proj`.
- Template `AGENTS.md` size and lint:
  - `wc -c madhoob-harness/templates/basic/AGENTS.md` -> `7956` bytes (`<= 8,000`).
  - `node .claude/skills/simple-english/lint.mjs madhoob-harness/templates/basic/AGENTS.md` -> exit `0`, `1261 words, 147 sentences, procedural (limit 20)`, `nothing the regexes can see`.
- Default skills and output style in `/tmp/verify-m23-proj`:
  - `.claude/skills/` contains exactly 4 directories: `design-mock`, `grill`, `plan-review`, `verify`.
  - `.agents/skills` symlinks to `../.claude/skills`.
  - `.claude/output-styles/simple-english.md` exists (`2905` bytes).
- **Observed note (generated file vs template):**
  - After `factory create` appends the `<!-- factory:skills -->` block into `/tmp/verify-m23-proj/AGENTS.md`, the generated file is `8638` bytes (`> 8,000`) and `lint.mjs` exits `1` with `1 trailing condition` on line 165 (`The loop runs on grill, plan-review, design-mock and verify, when this list carries them.`).
  - `madhoob-harness/templates/marketing/AGENTS.md` is `4240` bytes and exits `1` in `lint.mjs` (`5 total`: 3 trailing conditions, 1 sentence over limit, 1 synonym rotation).

### 2. Lean tasks and auto What Changed feed - HOLDS

- Commands in `/tmp/verify-m23-proj`:
  - `./factory ticket new "Email sign-in"` -> exit `0`, created `.factory/tickets/todo/F001-email-sign-in.md`.
  - `./factory start F001` -> exit `0`, `F001  todo -> in-progress`.
  - `./factory done F001 --behavior "Users can sign in with email" --where "Live on https://app.example.com" --check "npm test"` -> exit `0`, `F001  checks recorded: npm test`, `F001  in-progress -> done`.
- Generated change feed files:
  - `.factory/changes.json`: `"status": "live"`, `"id": "F001"`, `"title": "Email sign-in"`, `"behavior": "Users can sign in with email"`, `"where": "Live on https://app.example.com"`, `"reported": false`.
  - `.factory/changes.md`: includes `- **Email sign-in** (live - Live on https://app.example.com): Users can sign in with email (2026-11-20)` and the `Current state` table row with status `live`.
- `./factory changes` output (exit `0`) printed all 4 sections:
  - `## Latest changes`
  - `## Current state`
  - `## In progress / Next`
  - `## Needs your decision`
- Memory add:
  - `./factory memory add "Use PostgreSQL" "Store user accounts in PostgreSQL 16."` -> exit `0`, printed `D001  Use PostgreSQL` / `index: 1 line`.
  - Created per-decision file `.factory/memory/D001-use-postgresql.md`.
  - Rebuilt `.factory/memory.md` with `- D001 2026-11-20 - Use PostgreSQL` under `## Index` and the full entry under `## Entries`.

### 3. Hooks (compaction cap and `cloud-guard.mjs`) - HOLDS

- Compaction cap:
  - Added `F002` (`todo`) and seeded 250 additional per-decision files (`D002` through `D251`) under `.factory/memory/`, then ran `./factory memory index` (251 live decisions total).
  - Ran `node .factory/hooks/context-recovery.mjs` with stdin `{"source":"compact","cwd":"/tmp/verify-m23-proj","session_id":"v1"}`:
    - Exit code: `0`.
    - Stdout JSON size: `1876` bytes (`< 6,000`).
    - `hookSpecificOutput.additionalContext` includes `The board:` (`todo F002`, `done 1`), truncation notice `... +231 older decisions; run ./factory memory list`, and the newest 20 decisions (`D232` through `D251`).
- `cloud-guard.mjs` (tested via stdin PreToolUse JSON against `/tmp/verify-m23-proj/.factory/hooks/cloud-guard.mjs`):
  - `python3 -c 'import subprocess; print("pkill -f foo")'` -> exit `0`, decision `allow` (empty stdout).
  - `python3 -c "print('pkill -f foo')"` -> exit `0`, decision `allow` (empty stdout).
  - `pkill -f foo` -> exit `0`, decision `deny` (`This command stops processes by name or pattern...`).
  - `cat <<EOF\n$(whoami)\nEOF\n` -> exit `0`, decision `deny` (`Do not put code with backticks, $(...) or ${...} in a Bash heredoc (<<)...`).
  - `cat <<'EOF'\n$(whoami)\nEOF\n` -> exit `0`, decision `deny`.

### 4. Built-in Harness Plannotator (`./factory review` and `./factory diagram`) - HOLDS

- Created `/tmp/verify-m23-proj/.factory/plans/sample.md` with a Mermaid `flowchart LR` block, an SVG image reference (`![Architecture](./arch.svg)` backed by `arch.svg`), and a `### Q1:` decision block (`Option A` and `Option B`).
- Started `./factory review .factory/plans/sample.md --title "Sample" --no-open` in the background; server bound to `http://127.0.0.1:4397` and wrote `.factory/state/review.json`.
- HTTP checks via `curl`:
  - `GET /` -> HTTP `200`, `27662` bytes HTML containing Mermaid viewer support and `/api/submit` client call.
  - `GET /api/plan` -> HTTP `200`, JSON with `title: "Sample"`, `pages[0]` containing the Mermaid block, `arch.svg` reference, and parsed `decisions` entry `Q1` with `Option A` and `Option B`.
  - `GET /assets/arch.svg` -> HTTP `200`.
  - `POST /api/submit` with `{"decision":"approved","choices":{"Q1":"Option A"},"comments":[],"feedback":"Looks good"}` -> HTTP `200`, `{"ok":true,"review":{...}}`.
- Process exit and output:
  - `./factory review` exited with code `0`.
  - Stdout printed valid JSON: `{"version":1,"plan":".factory/plans/sample.md","title":"Sample","decision":"approved","choices":{"Q1":"Option A"},"comments":[],"feedback":"Looks good","at":"2026-11-20T17:18:17.254Z"}`.
  - Wrote `.factory/plans/sample.review.json` with the matching JSON payload.
- Diagram check:
  - `./factory diagram .factory/plans/flow.mmd` (valid `flowchart TD`) -> exit `0`, printed fenced Mermaid block.
  - `./factory diagram .factory/plans/bad.mmd` (invalid header) -> exit `2`, printed syntax error.

### 5. Modular CLI and clean release - HOLDS

- Line counts for all 11 files in `madhoob-harness/src/` (all `<= 1,500`, max `1181`):
  - `01-constants-project.mjs`: 352
  - `02-skills-gitignore.mjs`: 739
  - `03-board-tickets.mjs`: 983
  - `04-version-hashes.mjs`: 1176
  - `05-update-init.mjs`: 1046
  - `06-tickets-changes.mjs`: 1080
  - `07-report-milestones-agents.mjs`: 856
  - `08-target-slots-memory.mjs`: 933
  - `09-next-status-brief-size.mjs`: 1181
  - `10-review-diagram.mjs`: 1000
  - `11-help-cli.mjs`: 377
- `node madhoob-harness/scripts/build-cli.mjs --check` -> exit `0`, `build-cli check: ok (11 modules, max 1181 lines)`.
- `node madhoob-harness/scripts/release.mjs --check` -> exit `0`, `release check: ok`.

### 6. Global Claude safety hook (`~/.claude/hooks/block-rm-var.py`) - HOLDS

- Tested via stdin PreToolUse JSON against `python3 /Users/alihussain/.claude/hooks/block-rm-var.py`:
  - `aws s3 rm s3://bucket/$k` -> exit `0`, decision `allow` (empty stdout).
  - `docker rm $c` -> exit `0`, decision `allow` (empty stdout).
  - `rm -rf $DIR` -> exit `0`, decision `deny` (`Blocked by ~/.claude/hooks/block-rm-var.py: ...`).

## Cleanup

- Removed `/tmp/verify-m23-proj` and confirmed `ls -d /tmp/verify-m23-proj` returns `No such file or directory`.
