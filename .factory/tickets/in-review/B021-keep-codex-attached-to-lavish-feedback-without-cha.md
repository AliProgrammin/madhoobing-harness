---
id: B021
title: Keep Codex attached to Lavish feedback without changing the review UI
milestone: 
blocked-by: []
waiting-on: In the Agentic-lab Codex terminal, run /hooks and trust the updated Harness stop hook. Then send: continue the Lavish review. This activates the repair in the existing idle conversation.
owner: agent
session: 01a08058-9520-7f61-a7c4-471f7806ae59
---

## Goal

Codex keeps the same terminal conversation active until the user ends the Lavish review.

## Done when

- [x] A real Codex review receives two browser replies without a terminal prompt from the user.
- [x] The stop check uses only this conversation's Lavish wait handle and does not consume feedback itself.
- [x] Send & End releases the review after Codex collects the final response.
- [x] A user interrupt or factory pause stops automatic continuation.
- [x] Missing state and repeated failures do not trap Codex in an unlimited loop.
- [x] Claude behavior, the Lavish page, and terminal controls stay unchanged.
- [ ] The template and local adapter pass their tests. The user trusts the changed hook before activation.

## Notes

The user approved the repair and requires the same experience. The existing TUI has no exposed app-server endpoint.
Use the existing Codex Stop hook. D069 requires a person to trust the changed hook with /hooks.
Do not bypass trust, inject terminal text, launch a second agent against the live thread, or consume the live review queue.
The baseline transcript shows returned wait handle 77079 followed by a final answer before feedback arrived.
The repair is installed in Harness and the affected Agentic-lab project. Tests and review pass.
Only user trust and activation in the existing review remain. Proof is in `.factory/artifacts/verify-B021.md`.

## Checks

- 2026-09-08 green: node --test madhoob-harness/test/codex-lavish.test.mjs (55 passed), env -u CODEX_SESSION_ID -u CODEX_THREAD_ID npm test (407 passed), cd madhoobing-harness-ui && npm run typecheck, cd madhoobing-harness-ui && npm run dist (14 package checks and signing passed), cd madhoobing-harness-ui && CODEX_TEST_CLI=/Users/alihussain/.hermes/node/bin/codex npm run check:codex-lavish

## Commits

- 745f467 B021: keep Codex attached to Lavish feedback

## Evidence

- 2026-09-08 .factory/artifacts/verify-B021.md
