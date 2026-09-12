---
id: B022
title: Keep Lavish reviews attached across Codex projects
milestone:
blocked-by: []
waiting-on: Trust the personal Lavish hooks through /hooks, then start a new turn. Expired process 12270 is cleared in the actual transcript replay. Personal Codex instructions also show full copyable URLs.
owner: agent
session: 01a08058-9520-7f61-a7c4-471f7806ae59
---

## Goal

Codex keeps its own Lavish review attached across projects, including a reopened page with no poll and commands with custom state directories.

## Done when

- [x] The screenshot failure has a regression test: an opened page without a poll produces a continuation.
- [x] Literal custom state and port settings survive open, poll, and feedback receipts.
- [x] A personal hook works outside Harness projects without reading their boards.
- [x] Interrupt, user end, unknown state, and repeated failures release the conversation in tests.
- [x] Existing Claude behavior and terminal controls remain unchanged.
- [x] Tests and independent review pass. The report names the required personal hook trust step.

## Notes

The user requested a global Codex repair. Scope is this Mac's personal Codex configuration and the shared Harness implementation, not every machine or an upstream publication.
The screenshot and this thread show that the agent ended its poll, reopened the page, and ended its turn without another poll.
The previous helper detected only polls and rejected env-prefixed commands. There was no personal hooks.json.
Use the same decision engine through a personal adapter. Do not alter trust records, read login tokens, inject terminal input, or consume another session's feedback.
Contracts setup remains separate. The account alias question is read-only research.

## Checks

- 2026-09-08 green: node --test madhoob-harness/test/codex-lavish.test.mjs madhoob-harness/test/codex-lavish-global.test.mjs - 58 passed, env -u CODEX_SESSION_ID -u CODEX_THREAD_ID npm test - 410 passed, LAVISH_TEST_OPEN_FIRST=1 CODEX_TEST_CLI=/Users/alihussain/.hermes/node/bin/codex npm run check:codex-lavish - live two replies and Send & End passed, npm run embed - passed
- 2026-09-08 green: node --test madhoob-harness/test/codex-lavish.test.mjs madhoob-harness/test/codex-lavish-global.test.mjs - 59 passed after expired-handle fix, read-only replay of this conversation via lavishWaits - no pending handles

## Commits

- d371028 B022: keep personal Codex Lavish reviews attached
- a24314a B022: record passed acceptance checks
- 483a1ac B022: retire expired Lavish process handles

## Evidence

- 2026-09-08 .factory/artifacts/verify-B022.md
