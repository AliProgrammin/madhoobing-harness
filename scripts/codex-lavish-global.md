# Personal Codex Lavish hook

The personal configuration at `~/.codex/hooks.json` runs `scripts/codex-lavish-global.mjs` for Stop, UserPromptSubmit, and Interrupt.
It imports the shared template helper and decision engine from this checkout. Keep this checkout at its installed path.
The configuration uses the Mac's existing Node runtime. It does not change Claude Code or install a cloud hook.

After installation, use `/hooks` to trust these definitions in Codex. Start a new turn after trust.
Existing idle conversations require a user prompt. A hook does not wake a stopped process.

The helper reads only the current conversation's transcript. It recognizes literal Lavish open, poll, and end commands.
It supports native tool calls and the documented straight-line Code Mode call shape. Unknown JavaScript shapes fail open.
The global adapter stores release markers, observed review claims, and retry counts in `~/.codex/lavish-state`.
The `HARNESS_LAVISH_STATE_DIR` environment variable isolates that state for tests.
The hook never polls a review, reads a login token, or types into a terminal.

UserPromptSubmit releases previous reviews when the user starts a new request. Interrupt releases the current review.
The helper preserves a custom Lavish state directory and port from a literal command prefix.
The shared engine permits three attempts for an unchanged receipt, then releases the conversation.
Global ownership prevents an older observed receipt from replacing a newer one. It is not server-side ownership enforcement.
Do not share the same review between unrelated conversations. A running poll can still consume feedback after another client opens that review.
An interrupted claim write can leave a lock directory. The hook fails open on that lock rather than removing a lock whose owner is unknown.

The global instructions require a poll after every open or reopen. They forbid ending a review merely to finish a turn.
Those instructions guide behavior. The trusted hook provides the runtime continuation.

## Checks

Run `node --test madhoob-harness/test/codex-lavish*.test.mjs` for regression checks.
From `madhoobing-harness-ui`, run `LAVISH_TEST_OPEN_FIRST=1 CODEX_TEST_CLI=/Users/alihussain/.hermes/node/bin/codex npm run check:codex-lavish` for the opt-in live proof.
The proof uses a separate server, project, and state directory. It does not read the user's review queue.
