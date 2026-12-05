---
id: F145
title: Release guardrails: guard-change check, 128-case board guard suite, and fail-closed app install
milestone: M29
blocked-by: []
waiting-on:
owner: agent
touches: [madhoob-harness/scripts/release.mjs, madhoob-harness/test/, madhoob-harness/package.json, scripts/]
made: 95
---

## Goal

Prevent broken guard releases and failed app installs by gating guard releases, running a 128-case plus 20-random-board guard test suite, and wrapping app build-and-install into one fail-closed script.

## For whom and why

Harness maintainers and project owners. In v92 to v94, builder tests passed while independent checks caught 11, 8, and 6 guard defects, and a failed app build was installed on the next command.

## How to try it

Terminal in the repository root:

1. Run `cd madhoob-harness && nice npm run test:guards` and confirm the 128-case matrix plus 20 random boards pass.
2. Run `node madhoob-harness/scripts/release.mjs --check-guards` (or inspect `release.mjs` output on a diff touching hooks, question gates, or memory sorting) and confirm it flags guard changes as requiring an independent check before roll-out.
3. Run `node scripts/build-install-app.mjs --dry-run` (or verify with a failing check test) and confirm install never runs when build or checks exit non-zero.

## Done when

- [ ] `madhoob-harness/scripts/release.mjs` detects changes to stop hooks, question gates, or memory sorting and prints an explicit notice that an independent check must pass before roll-out (and exposes a `--check-guards` flag for scripted checks)
- [ ] `madhoob-harness/test/guard-matrix.test.mjs` runs a 128-case board-state matrix plus 20 seeded random boards against the stop hook and board lock with a per-case time limit, wired to `npm run test:guards` in `madhoob-harness/package.json`
- [ ] `scripts/build-install-app.mjs` builds `madhoobing-harness-ui`, runs its check command, and installs to `/Applications/Harness.app` only when every prior step exits 0 (and refuses to install on any failure), covered by unit tests
- [ ] `cd madhoob-harness && nice npm run test:guards` and `cd madhoob-harness && nice npm test` pass with exit code 0

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Checks

- 2026-12-05 green: cd madhoob-harness && nice npm run test:guards, cd madhoob-harness && nice node --import ./test/setup.mjs --test test/release.test.mjs test/release-flow.test.mjs, node madhoob-harness/scripts/release.mjs --check

## Commits

- df26e7b F145: release guardrails, 128-case board guard suite, and fail-closed app install
