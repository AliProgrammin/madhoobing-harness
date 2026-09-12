# M10 blind verification

Date: 2026-09-12

Scope: Requirements supplied for M10. This review did not read ticket notes, implementation plans, diffs, commit messages, credentials, or user sessions. It made no product changes.

## Result

All five requirements hold from the source, isolated tests, and built-output proof checked in this review. No requirement-breaking defect was found.

1. Holds - review guidance separates low and normal work from blind verification. `madhoob-harness/bin/factory.mjs:4194` permits self-check for low risk and one review for normal risk. It limits blind verification to milestone ends, pushes, and high risk. The CLI test at `madhoob-harness/test/proof.test.mjs:23-30` creates an isolated project and checks that exact hint.

2. Holds - records do not make a subset look like a repository-wide proof. Isolated CLI tests prove a targeted check cannot hide changed code (`madhoob-harness/test/reminders.test.mjs:119-133`), todo and blocked work prevent a drained-board claim (`135-148`), required milestones excuse person-owned work (`150-161`), and scoped or failed reports cannot hide repository changes (`163-178`). Receipt validation preserves the supplied command, revision, worktree, scope, environment, result, and time at `madhoob-harness/bin/factory.mjs:2924-2963`; it only reads JSON and records `attestation: "caller-reported"`. The isolated test at `madhoob-harness/test/proof.test.mjs:40-56` uses `touch MUST-NOT-EXIST` and proves it is not run. Milestone completion distinguishes declared required outcomes and excused person-owned or cancelled work at `madhoob-harness/bin/factory.mjs:3289-3310` and `4312`.

3. Holds - terminal identity uses a resolved full project path plus SHA-256 suffix, so basename, sanitized-name, and long-name collisions differ (`madhoobing-harness-ui/src/core/session-identity.ts:6-25`). A legacy session is accepted only after all panes prove ownership; sibling paths fail the boundary check (`session-identity.ts:28-33`; `src/core/herdr.ts` as exercised below). The terminal opens the selected named session and only kills its client PTY on detach (`src/core/terminal.ts:83-155`). `test/session-identity.test.ts:56-140` passed against isolated Unix sockets. It proves collision separation, pane routing, safe legacy handling, and no server kill, rename, or destroy.

4. Holds - initial connection failure and no reply settle to errors, and a lost socket fails in-flight calls then reconnects without replay (`madhoobing-harness-ui/src/renderer/src/web/bridge.ts:20-97`; `test/web-bridge.test.ts:26-66`). On `connection:restored`, the app calls `load()` (`src/renderer/src/App.tsx:29-39`), which reads projects, refreshes state, and derives attention (`src/renderer/src/store.ts:84-108`). Refreshes and pane/Lavish polls have single-flight guards (`store.ts:112-146`, `167-185`). The watcher limits itself to board inputs and the exact browser handoff, ignores artifact trees, emits board changes, and consumes handoffs (`src/core/watch.ts:13-66`). Its isolated check proves polling, artifact exclusion, board change, and late handoff behavior (`test/watch.test.ts:11-30`).

5. Holds - the basic agreement fast path and safety boundaries are asserted in `madhoob-harness/test/instructions.test.mjs:10-18`; the rendered template says a clear approved ticket is already a plan at `madhoob-harness/templates/basic/AGENTS.md:158`. The standalone milestone command builds first (`madhoobing-harness-ui/package.json:26-27`). Its built-only form first requires unchanged verified inputs and present verified outputs (`scripts/build-proof.mjs:34-64`), so changed or missing builds refuse. This review ran that check after the root-managed build and it passed.

## Commands run

- `node --test madhoob-harness/test/proof.test.mjs madhoob-harness/test/reminders.test.mjs` - 15 passed, 0 failed. These tests create and delete isolated temporary projects.
- `node --test madhoob-harness/test/instructions.test.mjs` - 6 passed, 0 failed. This checks the approved-work fast path and independent verification rules in the shipped template.
- `./node_modules/.bin/vitest run test/session-identity.test.ts test/web-state.test.ts test/core.test.ts test/build-proof.test.ts` from `madhoobing-harness-ui` - 21 passed, 0 failed. The terminal tests use isolated local sockets and fixtures.
- `./node_modules/.bin/vitest run test/watch.test.ts test/web-bridge.test.ts` from `madhoobing-harness-ui` - 6 passed, 0 failed. These tests use controlled watcher and WebSocket fixtures.
- `node scripts/build-proof.mjs check` from `madhoobing-harness-ui` - passed. This check reads the completed build proof and output; it does not rebuild.

## Limits

- I did not run a real Herdr daemon or use a live user terminal. The terminal proof uses protocol-level isolated sockets.
- I did not start a live browser server. Web bridge coverage uses a controlled socket and the core handoff test uses an isolated fixture.
- The UI build was root-managed. I verified its proof only; I did not rebuild it.

## Unrelated findings

None.
