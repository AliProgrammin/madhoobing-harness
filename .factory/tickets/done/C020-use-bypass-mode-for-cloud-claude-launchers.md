---
id: C020
title: Use bypass mode for cloud Claude launchers
milestone:
blocked-by: []
waiting-on:
owner: agent
session: 01a0872b-bf21-7ba2-bcbf-43b49f002cd5
---

## Goal

Start ccw, ccp, and yas in bypass-permissions mode on the existing cloud Harness runner.

## Done when

- [x] Fresh cloud launches of all three commands select bypass mode, not auto mode.
- [x] Each launcher retains its account profile, working directory, and argument forwarding.
- [x] Auth commands still work. Tests prove the launcher arguments without account tokens.
- [x] Source and installed launchers match. Existing sessions and credentials remain unchanged.
- [x] An independent check verifies the result and names the restart instructions for existing terminals.

## Notes

The user authorizes changes to these launchers on the existing cloud runner only. Do not change IAM, deploy an app, stop active sessions, or edit credentials. Record a recoverable copy of changed launcher files.

## Checks

- 2026-09-10 green: env -u CODEX_SESSION_ID -u CODEX_THREAD_ID npm test: exit 0, 438 tests passed, node --test factory-bridge/test/yas.test.mjs: exit 0, 6 tests passed, sh -n factory-bridge/ccw factory-bridge/ccp factory-bridge/yas: exit 0, Source and installed launcher SHA-256 checksums match, git diff --cached --check: exit 0

## Commits

- 3839769 C020 Start cloud Claude launchers in bypass mode

## Evidence

- 2026-09-10 .factory/artifacts/C020-checks.md
- 2026-09-10 .factory/artifacts/verify-C020.md
