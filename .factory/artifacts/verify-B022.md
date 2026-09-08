# B022 - Global Codex Lavish repair

## Result

The repair is installed in this Mac's personal Codex configuration. Activation requires the user's hook trust.
The user must start a new turn after trust. No agent can wake an already idle conversation through a Stop hook.

## Cause

The screenshot matches this thread: the agent ended a live review, reopened its page, then stopped without a poll.
The existing project helper recognized polls only. It rejected the custom state-directory command prefix used for this page.
There was no personal Codex hooks.json. The prior repair was not global.

## Changes

- Personal AGENTS.md requires a listener after open and reopen, with the same state directory and port.
- Personal hooks.json runs the global adapter for Stop, UserPromptSubmit, and Interrupt.
- The adapter uses the existing helper and decision engine. It does not select unrelated board work.
- The helper tracks open receipts, custom namespaces, poll handles, and final feedback.
- Personal markers release old reviews on new requests and interrupts. Updated project hooks defer to the personal handler for that turn.
- A locked claim protects newer observed receipts from older conversations. Unknown states and lock failures release the turn.
- Claude's adapter and application controls did not change. No app restart or cloud update was required.

Personal paths: `/Users/alihussain/.codex/hooks.json`, `/Users/alihussain/.codex/AGENTS.md`.
The new hook refers to this checkout's `scripts/codex-lavish-global.mjs`. Keep this checkout at its current path.
No prior personal hook file existed. The existing personal identity line was preserved.
No trust records, login tokens, or existing review queues were changed.

## Checks

- `env -u CODEX_SESSION_ID -u CODEX_THREAD_ID npm test` - exit 0, 410 passed.
- `node --test madhoob-harness/test/codex-lavish.test.mjs madhoob-harness/test/codex-lavish-global.test.mjs` - 58 tests, final result recorded in the ticket.
- `node --check scripts/codex-lavish-global.mjs` - exit 0.
- `npm run embed` in madhoobing-harness-ui - exit 0.
- `git diff --check` - exit 0.
- `LAVISH_TEST_OPEN_FIRST=1 CODEX_TEST_CLI=/Users/alihussain/.hermes/node/bin/codex npm run check:codex-lavish` - exit 0.

The live test used Codex 0.153.4, a separate server, and scratch state.
It opened the page without a poll, attempted to stop, then received the continuation and started the listener.
The browser sent two replies. Codex answered both. Send & End returned final feedback and Codex exited cleanly.
Proof: `/private/var/folders/ly/qznmwxnn0sq3m_zzm3ffd3w80000gn/T/B021-lavish-cg2fOp/`.
The proof folder prefix is inherited from the earlier test. It contains proof.log and review.png.
Only isolated test invocations bypassed hook trust. The user's sessions still require trust.

## Failures corrected

Two early assertions expected the old reason text. The behavior checks passed after updating that expectation.
One command ran template tools from the UI directory and returned MODULE_NOT_FOUND. It ran again from the repository root.
A live run failed because the helper compared an ordinal to a wall-clock timestamp. Receipts now prefer their timestamp.
Another live run timed out on a project-only counter after the global hook took ownership. The proof now observes the actual Stop input.
An intermediate full run failed during template edits. The final full run passed all 410 tests.

## Review and limits

After the first handoff, the real Stop hook retried expired process 12270. Its failed tool call had no normal result envelope.
The helper now clears a handle only when a bound write_stdin call returns its exact unknown-process error.
The new regression and all focused checks pass: 59 tests, exit 0.
A read-only replay of this actual conversation now returns no pending Lavish handles.
This follow-up received an own review against the failed-handle requirement. The template, local helper, and embedded helper match.

A separate reviewer checked ownership, namespaces, hook cooperation, and Claude preservation.
The final review found no blocking issue in the trusted new-turn path.
The missing-marker fallback was corrected after that review and covered by the final focused test run.
Server-side ownership is not supplied by this repair. Do not use one review from unrelated conversations.
A killed claim writer can leave a lock. The hook fails open rather than remove a lock with an unknown owner.
Unknown JavaScript call shapes also fail open. Global instructions remain necessary.

## Claude account question

The Mac's ccp function selects .claude. Its ccw function selects .claude-work and loads that profile's token.
No token was read. The cloud's ccp alias starts plain Claude, and factory-session also starts plain Claude.
A separate cloud work profile requires a separate sign-in. An interactive shell function does not change automatic Harness launches.
No cloud account or launcher was changed.
