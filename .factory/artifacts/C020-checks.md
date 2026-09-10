# Cloud launcher checks

## Scope

Runner: `factory-runner`, `i-0818afbc262c8dc99`, `us-east-1`.
Changed only `/usr/local/bin/ccw`, `/usr/local/bin/ccp`, and `/usr/local/bin/yas`.
The prior ccw and yas files are saved in `/var/tmp/C020-launchers.Q5ZRIs`.
The ccp executable is new. The existing ccp alias already uses bypass mode and was not changed.
No account files, running sessions, IAM rules, or app releases were changed.

## Proof

- Source commit: `3839769`.
- `env -u CODEX_SESSION_ID -u CODEX_THREAD_ID npm test`: exit 0, 438 tests passed.
- `node --test factory-bridge/test/yas.test.mjs`: exit 0, 6 tests passed.
- `sh -n factory-bridge/ccw factory-bridge/ccp factory-bridge/yas`: exit 0.
- `git diff --cached --check`: exit 0.
- `node .claude/skills/simple-english/lint.mjs --type descriptive factory-bridge/yas.md`: exit 0 after wording fixes.
- The installed files match the source SHA-256 checksums.
- All three cloud launchers return `2.1.267 (Claude Code)` for `--version`.
- `ccw auth status` and `ccp auth status` exit 0. `yas auth status` exits 1 because that profile is not signed in.

## Failed probes

The install command copied all files and printed matching hashes. Its later shell loop failed
with `Command '' not found` because nested login-shell quoting lost the loop variable.
A second probe used explicit launcher commands. All three version checks passed.
The second command ended with exit 1 at the unsigned-in yas profile. No account output was printed.
The independent review checks auth state separately from argument parsing.

## Handoff

Existing Claude sessions retain their old mode. When work is safe to stop, exit Claude.
From the same project folder, run `ccw --continue`, `ccp --continue`, or `yas --continue`.
Use the same account launcher as before. The yas profile needs `yas auth login` first.
Bypass mode removes routine command prompts. It does not expand project scope or service access.
