---
id: F025
title: The app's check chain is green as one run: the lavish check inside the chain
milestone: 
blocked-by: []
waiting-on:
owner: agent
milestone: M5
risk: normal
---

## Goal

`npm run check` in `madhoobing-harness-ui` is green as one run.

## Done when

- [ ] The cause of `lavish-check.mjs` failing 3 of 15 inside the chain and passing 15 of 15 alone
      is found and written in this ticket, with evidence.
- [ ] The fix is in the scripts (an earlier script leaving state behind, or lavish-check assuming
      a clean start), not a retry loop and not a skip.
- [ ] `npm run check` exits 0 twice in a row, run and watched, with every script's count shown.
- [ ] The scripts create what they need: `e2e.mjs` and `overlay-check.mjs` must not depend on a
      fixture folder outside the repo that a person has to keep alive. If the fixture must exist,
      the script makes it in a temp dir from the vendored harness.

## Notes

Seen on 2026-09-04, three times: the chain `build, e2e, herdr, create, dock, lavish` stops at
lavish with "serving a plan from the dock prints a url - (none on the pane)", "a plan handed over
from the dock opens in the app", "the address bar holds the plan url - (empty)". Alone, 15/15.
A default `herdr server` runs in tmux session `herdr` on this Mac. The fixture
`project9-lxin-lklrg` beside the app lost its `.factory` once already and was re-made by hand.

## Cause

The checks type into the dock with a lone Escape first: `term-host.click()`, then
`page.keyboard.press('Escape')`, then the command. herdr holds an escape key and, under the
load of a full run, flushes it late as a raw ESC byte. herdr's own client log warns this on
every run: "flushing lone escape after input timeout ... may reach the pane as plain esc". The
dock shell runs zsh in emacs mode, so a raw ESC is the Meta prefix: the keystrokes after it
become Meta chords that drop, transpose, and complete instead of typing. When an earlier
script left text on the line (dock-check's wheel test recalls `seq 1 300` into the buffer), the
chords mangle the two together. The captured failure typed
`npx -y lavish-axi .factory/plans/plan.html` and the pane read
`sevish-axi .factory/plans/plan.htmlq 1 300` - the tail `q 1 300` is that leftover `seq 1 300`.
So `lavish-axi` never ran, no url reached the pane, and the last three plan checks failed. Alone
the timing rarely crosses herdr's flush window, so the escape stays held and the command types
clean - 15/15.

Evidence: `.factory/artifacts/F025-repro-chain.log` (12/15 in the chain),
`F025-repro-lavish-alone.log` (15/15 alone), and the two green runs
`F025-check-run-1.log` / `-2.log`. The probe under `scripts/` proved a raw ESC before typed
text turns the keys into Meta chords in this shell.

## Fix

The checks now start each dock command from a known-empty line with Ctrl-C, not a lone Escape.
Ctrl-C is passed straight to the pane, abandons whatever the line held, and is never a Meta
prefix, so the command types clean whatever an earlier script left behind. Changed in
`lavish-check.mjs` (two sites) and `dock-check.mjs` (one site).

The checks also no longer depend on `project9-lxin-lklrg` beside the repo. `scripts/_fixture.mjs`
builds a fixture from the vendored harness in a temp dir - two tickets and four artifacts, two of
them images - with a unique name so its herdr session is its own. `e2e.mjs`, `overlay-check.mjs`,
`dock-check.mjs` and `lavish-check.mjs` use it and delete it after. dock-check's terminal-link
click also aims at the url's own characters, not the padded row centre, so a narrow dock no
longer misses the link. `_wheel.mjs`, `scroll-repro.mjs` and `packaged-check.mjs` still name
project9; they are not in the `npm run check` chain and are left alone.

## Checks

- 2026-09-04 green: cd madhoobing-harness-ui && npm run check

## Evidence

- 2026-09-04 madhoobing-harness-ui/.factory/artifacts/F025-check-run-1.log - chain green, exit 0, every script count (local only)
- 2026-09-04 madhoobing-harness-ui/.factory/artifacts/F025-check-run-2.log - chain green again, exit 0 (local only)
- 2026-09-04 madhoobing-harness-ui/.factory/artifacts/F025-repro-chain.log - reproduced: chain stops at lavish 12/15 (local only)
- 2026-09-04 madhoobing-harness-ui/.factory/artifacts/F025-repro-lavish-alone.log - lavish alone 15/15 (local only)

## Review, 2026-09-04 15:40

Read against the list by the orchestrator. The cause is written with the captured pane text and
a pty probe; the fix is in the scripts (Ctrl-C instead of a lone Escape before a typed command,
a fixture the scripts make in a temp dir); the chain ran green twice with every count shown.
Left as named: `_wheel.mjs`, `scroll-repro.mjs` and `packaged-check.mjs` still name the old
fixture; none is in the `check` chain.

## Commits

- eb89c68 board: M5 proof round 1, F024 and F025 filed and in progress
- 3e9fafe F025: clear the dock line with Ctrl-C so the check chain is green as one run
