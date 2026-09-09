# F042 checks

## Result

The general marketing template works through the CLI and the app Market option. Company
setup starts with grilling. The template includes 50 pinned upstream skills with MIT notices,
shared board and runtime files, and local marketing setup, routing, operations, and tool guidance.

## Commands and results

- `env -u CODEX_SESSION_ID -u CODEX_THREAD_ID npm test` at the repository root: exit 0, 435 tests passed.
- `node --test madhoob-harness/test/marketing.test.mjs`: exit 0, five lifecycle tests passed after the final memory and setup changes.
- `npm run typecheck` in the UI package: exit 0.
- `npm test` in the UI package: exit 0, 89 tests passed, including real marketing create and init calls.
- `npm run build` in the UI package: exit 0, desktop and web bundles built. Vite reported its existing large-chunk warning.
- `npm run embed` in the UI package: exit 0, source CLI and both templates copied into app resources.
- `node scripts/create-check.mjs` in the UI package: exit 0, 34 checks passed. The optional herdr workspace check was skipped because the daemon was absent.
- `node scripts/skills-check.mjs` in the UI package: exit 0, 23 checks passed.
- `node scripts/update-check.mjs` in the UI package: exit 0, 40 checks passed on a serial retry.
- `node madhoob-harness/scripts/update-marketing-vendor.mjs`: exit 0, 50 skills imported from the pinned commit.
- `git diff --check`: exit 0.

## Final release checks

The final vendor import, template lock refresh, app embed, five marketing lifecycle tests,
and `git diff --cached --check` all exited 0. The source commit is `75d45ea`.

## Desktop project

Created `/Users/alihussain/Desktop/marketing` with `--template marketing`. Its own
`./factory next --peek --json` returned the marketing setup step with no tickets.
File checks confirmed the template, shared runtime files, and setup skill, with no company context.
Git was initialized on `main`, with project Git hooks and scaffold commit `3d33492`.
The working tree is clean. No company interview was started for the user.

## Earlier failures and limits

The first creation check reached the project, then stopped with `no herdr server is running`.
The check now treats that optional service as unavailable and still checks the real project files.
The first update check stopped during a second Electron launch with
`page.waitForTimeout: Target page, context or browser has been closed`. The serial retry passed.

`node scripts/web-check.mjs` exited 1 with 78 of 79 checks passing. Its failure was
`FAIL and its path is typed into the terminal`. The pasted image file existed, but the terminal
did not show its path. This is outside the changed marketing surface and is recorded in M000.

No paid generation, provider login, publishing, cloud deployment, or installed-app replacement occurred.
The full app `npm run check` chain was not run. Relevant creation, skills, update, and web scripts ran as listed.

## Visual evidence

The creation dialog and created project were opened and inspected at:

- `madhoobing-harness-ui/.factory/artifacts/e2e/13-new-project.png`
- `madhoobing-harness-ui/.factory/artifacts/e2e/14-created.png`

The independent requirement review is in `verify-F042.md`. It retains the initial finding
and the later check that confirms the corrected neutral memory and update preservation.
