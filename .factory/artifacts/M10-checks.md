# M10 checks

The requested audit fixes are implemented in the repository and embedded templates. No cloud deployment, installed Mac app, or other project was updated.

## Passing checks

- `npm test` in `madhoob-harness`: 376 passed, 0 failed. Exit 0.
- `npm test` in `madhoobing-harness-ui`: 111 passed, 0 failed. Exit 0.
- `npm run typecheck` in the UI: exit 0.
- `npm run build` in the UI: desktop and web output built. Exit 0.
- `npm run check:milestones:built` in the UI: matching build proof and real browser milestone journeys passed. No second build.
- `node scripts/state-recovery-check.mjs` in the UI: real browser disk-change and socket-recovery journeys passed. No page errors.
- `git diff --check`: exit 0.
- Independent review: 48 focused checks passed. See `verify-M10.md` for each requirement and evidence.

## Failures corrected during the work

The first full CLI run had 368 passes and 8 failures. Six fixture checks inherited the host Codex session ID. Two assertions expected the old `Verify F001 yourself` text. The test environment now clears that inherited ID unless a test sets it. The assertions check the new risk-based review text. The full rerun passed all 376 tests.

The new reminder tests first reproduced hidden source changes and false empty-board reports. The repaired reminder passes all those cases.

An initial browser experiment restarted the server. That invalidates its in-memory login sessions and requires sign-in. Authentication policy remains unchanged. The final test drops the socket while the authenticated server stays up.

One build invocation used the repository root and returned `Missing script: "build"`. The UI build command then ran from its declared package and passed.

## Limits

The web build still reports its existing chunk-size warning above 500 kB. This is not a test failure.
Terminal routing uses real isolated Unix sockets and a mocked terminal process, not a live user Herdr session.
This proof covers the named audit fixes. It is not a repository-wide verification receipt or a measured task-speed comparison.
The paired-run measurement protocol is in `madhoob-harness/docs/harness-measurement.md`.
