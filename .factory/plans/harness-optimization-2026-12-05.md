Round 1 of about 1

# Harness optimization plan - 2026-12-05

The work: optimize Madhoobing Harness (v95) to cut small-task overhead, close the two main SDLC gaps (Architecture and Release), simplify the 16,146-line CLI, bring OpenCode and Codex to parity with Claude Code, and measure real speed against plain agents. Nothing changes before you approve.

## Current baseline

- **Version:** v95 (991 commits, 68 test files).
- **CLI size:** 16,146 lines compiled into `.factory/cli.mjs` from 20 source files (`09` through `09h` hold 8 layered files).
- **Shipped defaults:** 151-line `AGENTS.md` (~2.8k tokens), 29 default skills in `madhoob-harness/templates/basic/.claude/skills/`, and 9 hooks.
- **Stop hook runtime:** 3 separate Node processes fire on every Claude Code Stop (`claude.mjs`, `board-commit.mjs`, `verify-reminder.mjs`).
- **Host parity:** Claude Code runs all 9 hooks. OpenCode, Codex, and Cursor run `AGENTS.md` and the stop hook only.
- **Historical cost:** `madhoob-harness/docs/harness-measurement.md` records 59% of 59 agent hours spent on review and rework, with no matched paired runs yet.
- **Comparison with AWS AI-DLC (`awslabs/aidlc-workflows` v2.11.5):** Same core philosophy (disk-first state, multi-host engine, human gates, walking skeleton, independent review, learning loop). AWS AI-DLC adds selectable workflow profiles (`express`, `bugfix`, `feature`, `enterprise`) and covers Architecture, Compliance, IaC, and Operations. Your harness is stronger at autonomous ticket loops, parallel worktrees, browser QA, and Interrogator review.

```mermaid
flowchart LR
    U[User Request] --> P{Workflow Profile}
    P -->|fast| F[Direct Code + Self Check]
    P -->|standard| S[Ticket Loop + Checks + 1 Review]
    P -->|strict| H[Grill + 1-Page Arch + Ticket Loop + Blind Verify + Release Check]
    F --> D[Done]
    S --> D
    H --> D
```

## Access and checks

- `.factory/project.md` lists no external `## Access` entries.
- Local app path: `/Applications/Harness.app`.
- Test command: `cd madhoob-harness && nice npm test`.
- Known red checks: None.

---

## Proposal 1: Explicit workflow profiles (`fast`, `standard`, `strict`)

**Observation.** Today `AGENTS.md` relies on prose ("1-turn fix: no ticket", Low/Normal/High risk) to size ceremony. Agents still run heavy ticket and review steps on small tasks, or skip needed gates on risky work.

**Cause.** There is no machine-readable profile switch in `.factory/config` or `./factory goal` that both hooks and agents obey.

**The change.**
- Add `profile: fast | standard | strict` to `.factory/config` and `./factory goal start --profile <name>` (default: `standard`).
- **`fast`:** Bugfix, PoC, or small scoped edit. Skips grilling, PM skills, and per-stop board commits. Keeps command safety guards and self-checks.
- **`standard`:** Normal features. Current ticket loop, checks, and one review against "Done when".
- **`strict`:** Security, payments, tenant boundaries, production, or new system foundations. Requires grilling, the 1-page Architecture check, blind `verify`, and the Release readiness check.

**Tradeoff.** Cuts turns, tokens, and wait time on small tasks while making high-risk enforcement deterministic.

**Risk.** An agent could pick `fast` to skip checks on risky work. Only the user or `.factory/config` sets `fast`; touching auth, payments, migrations, or production escalates to `strict`.

:::question
[p1] Workflow profiles: Do I add `fast`, `standard`, and `strict` profiles to the harness and hooks?

- [ ] Build all 3 profiles (`fast`, `standard`, `strict`) with `standard` as default
- [ ] Build 2 profiles only (`fast` and `strict`)
- [ ] Not now
- [ ] No

Recommended: Build all 3 profiles (`fast`, `standard`, `strict`) with `standard` as default
:::

---

## Proposal 2: Merge the 3 Stop hooks and trim the 29 default skills

**Observation.**
- Every Claude Code `Stop` event spawns 3 Node processes (`claude.mjs`, `board-commit.mjs`, `verify-reminder.mjs`), each loading `.factory/` state again.
- Every new project receives 29 default skills, including 10 separate PM skills and 3 niche engineering skills (`database-migrations`, `migrate-oxlint-config`, `install-anti-slop`).

**Cause.** Each new feature added another hook file and another default skill without consolidating older ones.

**The change.**
- Combine `claude.mjs`, `board-commit.mjs`, and `verify-reminder.mjs` into one `stop-runner.mjs` process per turn. Keep their logic modular inside shared helper files.
- Consolidate the 10 PM skills into 2 lean skills: `product-discovery` (problem, assumptions, user journey, PRD) and `spec` (user stories, acceptance criteria, prioritization).
- Move `database-migrations`, `migrate-oxlint-config`, and `install-anti-slop` out of `templates/basic/` into opt-in skill overlays (keeping retired/moved entries clean per `D034`).
- Target default pack: ~12 to 15 core skills.

**Tradeoff.** Lower per-turn latency, cleaner skill discovery for every host, and less maintenance on every `factory update`.

**Risk.** Existing projects that expect the old PM skill names need a smooth update path. Follow `D034` (`RETIRED` list) so `factory update` handles the rename cleanly without breaking custom edits.

:::question
[p2] Hook merge and skill trim: Do I merge the 3 Stop hooks and cut default skills from 29 to ~14?

- [ ] Build both - merge the Stop hooks into 1 process and trim default skills
- [ ] Merge the Stop hooks only - keep all 29 default skills as they are
- [ ] Trim default skills only - keep the 3 separate Stop hooks
- [ ] No

Recommended: Build both - merge the Stop hooks into 1 process and trim default skills
:::

---

## Proposal 3: Close the two SDLC gaps (Architecture and Release checks)

**Observation.** The harness covers Product Discovery, UI mocks, Code, and QA well, but skips two high-cost SDLC layers: System Architecture (ADRs, NFRs, contracts) and Release/Operations readiness (env vars, rollbacks, health checks, observability).

**Cause.** The pipeline jumps straight from grilling and UI mocks to implementation tickets, and ends at code verification.

**The change.**
- **1-page Architecture & NFR block:** Add an `## Architecture` section to the Interrogator plan template for new projects and `strict` goals (data model, auth and tenant boundaries, API contracts, failure modes, scale/cost limits). No separate 10-stage enterprise ceremony.
- **1-page Release & Ops checklist skill (`release-readiness`):** Runs only in `strict` mode or before a production deploy. Checks required env vars and secrets, migration rollback safety, health endpoint or smoke test, and error logging.

**Tradeoff.** Adds ~10 minutes up front on major projects to prevent structural rewrites and broken deploys. Skipped completely in `fast` and normal `standard` tickets.

**Risk.** Could feel heavy if triggered on ordinary features. Gate both strictly on new projects, major architecture changes, or `strict` profile.

:::question
[p3] SDLC gaps: Do I add the 1-page Architecture block and the `release-readiness` check?

- [ ] Build both - gated to new projects and `strict` work only
- [ ] Architecture block only - skip Release/Ops check for now
- [ ] Not now
- [ ] No

Recommended: Build both - gated to new projects and `strict` work only
:::

---

## Proposal 4: Prune the CLI and lock in the 2026-12-05 release guardrails

**Observation.** `.factory/cli.mjs` is 16,146 lines across 20 files, with 8 files stacked in the `09` group (`09` to `09h`). In v92 to v94, 3 independent checks found 11, 8, and 6 defects in guard changes that passed builder tests.

**Cause.** Rapid fixes were layered onto existing modules, and release commands do not enforce guard verification or fail-closed app installs.

**The change.**
- **Ship the 3 guardrails from `session-review-2026-12-05.md`:**
  1. Release command checks whether a diff touches stop hooks, question gates, or memory sorting, and requires a recorded independent check before roll-out.
  2. Add the 128-case board matrix and 20 random board tests to a dedicated `npm run test:guards` command that runs before guard releases.
  3. Add one fail-closed build-and-install script for `Harness.app` that installs only on exit code 0.
- **CLI refactor (in a separate clean slice after guard tests exist):** Split `09` through `09h` into clean domain modules (`board`, `tickets`, `questions`, `memory`, `verify`, `update`) and remove dead legacy branches.

**Tradeoff.** Cuts defect rate on harness releases and makes future changes faster and safer.

**Risk.** Refactoring a 16k-line CLI without strong tests risks regressions. Run the refactor strictly after the 128-case guard suite is in place.

:::question
[p4] CLI cleanup and guardrails: Do I ship the 3 release guardrails and refactor the CLI modules?

- [ ] Build both - guardrails first, then domain refactor of `madhoob-harness/src/`
- [ ] Guardrails only - skip the CLI module refactor for now
- [ ] Not now
- [ ] No

Recommended: Build both - guardrails first, then domain refactor of `madhoob-harness/src/`
:::

---

## Proposal 5: Bring OpenCode and Codex up to Claude Code parity

**Observation.** Today `cloud-guard.mjs`, `context-recovery.mjs`, `board-commit.mjs`, and `verify-reminder.mjs` run on Claude Code only. OpenCode and Codex miss PreToolUse command guards and compaction recovery.

**Cause.** Early guards were wired directly to Claude Code's `.claude/settings.json` hook payload instead of shared core modules.

**The change.**
- Extract host-neutral logic for command guards and compaction recovery into `.factory/hooks/guard-engine.mjs` and `.factory/hooks/recovery-engine.mjs` (following `D173`: one engine, one adapter per host).
- Wire OpenCode's `.opencode/plugins/` adapter to call both the command guard and compaction/idle hooks.
- Wire Codex hooks for every hook event Codex supports, and document any remaining host limits clearly in `README.md`.

**Tradeoff.** Makes OpenCode and Codex first-class citizens without changing Claude Code behavior (preserving `D004`).

**Risk.** Host hook APIs differ in payload format. Keep Claude Code's adapter untouched during rollout and test each host in isolation.

:::question
[p5] Host parity: Do I wire shared command guards and compaction recovery to OpenCode and Codex?

- [ ] Build for OpenCode and Codex (while preserving Claude Code behavior)
- [ ] Build for OpenCode only first
- [ ] Not now - Claude Code parity is enough for now
- [ ] No

Recommended: Build for OpenCode and Codex (while preserving Claude Code behavior)
:::

---

## Proposal 6: Run the 4-task paired benchmark

**Observation.** `madhoob-harness/docs/harness-measurement.md` defines a matched benchmark protocol, but no paired runs exist yet. Without data, overhead vs. quality tradeoffs are guesses.

**Cause.** Feature and bug work always came before benchmarking.

**The change.**
- Run 4 matched tasks on isolated git checkouts (same model, same prompt, alternating order):
  1. Small approved bugfix (plain agent vs. harness `fast`).
  2. Medium end-to-end feature (plain agent vs. harness `standard`).
  3. Ambiguous UI feature (plain agent vs. harness `standard`).
  4. High-risk auth or data-boundary change (plain agent vs. harness `strict`).
- Record wall time, token cost, human turns, and escaped defects found by an independent evaluator.
- Write the results into `madhoob-harness/docs/benchmark-results.md` and cut any rule or hook that adds cost without reducing defects.

**Tradeoff.** Gives hard numbers on where the harness wins and where it wastes tokens.

**Risk.** Costs API tokens and ~2 to 3 hours of run time. Cap each run with a strict timeout and small reproducible repo fixtures.

:::question
[p6] Paired benchmark: Do I run the 4-task matched benchmark after the `fast` profile and hook merge land?

- [ ] Yes - run all 4 matched tasks and publish the results table
- [ ] Run 2 tasks only (small bugfix + high-risk change) to keep cost low
- [ ] Not now
- [ ] No

Recommended: Yes - run all 4 matched tasks and publish the results table
:::

---

## Execution order (if approved)

| Phase | Work | Verification |
|---|---|---|
| **Phase 1: Immediate wins** | Proposal 4 guardrails (release check, 128-case guard suite, fail-closed app install) + Proposal 2 (single Stop hook + skill trim) | `cd madhoob-harness && nice npm test`, `npm run test:guards`, blind check on stop hook |
| **Phase 2: Overhead & parity** | Proposal 1 (`fast`/`standard`/`strict` profiles) + Proposal 5 (OpenCode and Codex shared guards and compaction recovery) | Host regression tests for Claude Code, OpenCode, Codex; blind check on profile/guard boundary |
| **Phase 3: SDLC & proof** | Proposal 3 (1-page Architecture block + `release-readiness` skill) + Proposal 6 (paired benchmark) + Proposal 4 CLI domain refactor | Full test suite + benchmark report + blind check before release |
