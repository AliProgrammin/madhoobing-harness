# B021 - Codex and Lavish feedback

## Result

The local repair passes the checks. Activation in the user's Codex session still requires hook trust.
The Lavish page, buttons, terminal controls, and Claude adapter did not change.

## Cause and repair

The original Agentic-lab transcript returned wait handle 77079, then Codex ended its turn before feedback arrived.
A read-only historical replay now identifies that exact handle, including the mixed Code Mode call that started it.

The Codex adapter reads its own transcript and gives the shared engine an owned wait.
The engine continues that conversation before Stop. It does not consume feedback or type into a terminal.
It keeps received feedback attached until the next poll. It collects final feedback before release.
An interrupt invalidates old calls. A pause wins. Three failed continuations for one receipt release the stop.
Unknown call formats fail open. This is not a generic JavaScript interpreter.

The existing TUI has no exposed app-server endpoint. A second app server cannot safely take over that active conversation.
The repair uses the existing hook instead. The user must trust the changed definition with /hooks.
An already-idle conversation also needs one user prompt to continue its review.

## Checks

- `node --test madhoob-harness/test/codex-lavish.test.mjs` - exit 0, 55 checks.
- `env -u CODEX_SESSION_ID -u CODEX_THREAD_ID npm test` - exit 0, 407 checks.
- `cd madhoobing-harness-ui && npm run typecheck` - exit 0.
- `cd madhoobing-harness-ui && npm run dist` - exit 0, four signing checks and 14 package checks.
- `cd madhoobing-harness-ui && CODEX_TEST_CLI=/Users/alihussain/.hermes/node/bin/codex npm run check:codex-lavish` - exit 0.
- `git diff --check` - exit 0.

The live test used Codex 0.153.4 and a separate Lavish server and project.
It sent B021_FIRST_REPLY and B021_SECOND_REPLY through the unchanged browser buttons.
Codex answered both without a terminal prompt. Send & End produced REVIEW_ENDED and a clean process exit.
The final test refused any expired-handle retry and passed.
No user review queue was read by a poll or changed by a test.

Live proof: `/private/var/folders/ly/qznmwxnn0sq3m_zzm3ffd3w80000gn/T/B021-lavish-Vj00HB/`.
The directory contains proof.log, hook-input.jsonl, hook-output.jsonl, and review.png.
The same browser surface was inspected in the prior clean run at B021-lavish-khOC9J/review.png.
All test processes and review servers ended. All review and test agents returned and closed.

## Review

A separate reviewer found late-result, final-feedback, and output-ownership defects.
Each defect gained a regression check. The final review found no remaining defects in those cases.
Claude's existing adapter stayed byte-identical. Its regression checks pass.

## Test failures corrected

The first fixture used the macOS /var alias instead of the canonical /private/var path.
A subsequent fixture lacked the factory CLI that identifies a complete project.
Native tool receipts can precede Lavish's first output. Code Mode can also defer those receipts through a cell.
Both receipt paths now have tests.

A spawned test command selected Codex 0.138.0 despite the shell's 0.153.4 command.
It failed with: `The 'gpt-6-astra' model requires a newer version of Codex.`
The test now accepts CODEX_TEST_CLI and prints the actual binary and version.
No installed Codex version or user PATH changed.

The isolated sandbox first refused local networking: `listen EPERM: operation not permitted 127.0.0.1`.
The scratch proof now enables networking in its workspace sandbox.
Only the reviewed scratch hook uses --dangerously-bypass-hook-trust. Real project trust is unchanged.

The first full suite inherited the host session ID and failed six session-isolation assertions.
Removing those variables from the test command fixed those failures without changing product behavior.
The new hook also required the expected hook count to change from 12 to 13.

## Installation

The affected Agentic-lab project received only codex.mjs, engine.mjs, and codex-lavish.mjs.
Its old files matched the shipped hashes before replacement.
Backups: `/Users/alihussain/Library/Caches/Harness-B021-VJcxT5/Previous-codex.mjs` and `Previous-engine.mjs`.
The root hook, template hook, Agentic-lab hook, and packaged hook have SHA-256:
`f993444683309360fda6537c462dd525bcf2d6ae792bb09607a8c1a62f56a243`.

The replacement app passes strict nested signature verification and reopened as PID 88480.
The affected Codex process, PID 58862, and all 15 original shared terminal servers stayed alive.
The old app is recoverable at `/Users/alihussain/Library/Caches/Harness-B021-VJcxT5/Previous-installed.app`.
Installation is complete. The user must trust the changed hook and continue the idle review once.
