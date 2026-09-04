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
