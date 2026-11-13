---
id: M21
title: The harness keeps a product small and close to the brief
requires: [B065, F090, F091, F092, F093]
---

Runs end to end: in a new project: ./factory brief set, ./factory ticket new --serves outside, ./factory next (prints ask)

## Goal

A project built with the harness stays close to the user's first request and does not grow without the user seeing it. A stopped helper agent does not stop the work.

## Ships when

- [x] Harness version 41 has the five tickets, with the full suite green.
- [x] Version 41 is in the 9 active projects, and the stop hook exits 0 in each.
- [x] One blind check of the five outcomes against the tickets finds no open defect.
- [ ] The installed app carries version 41 and the mock A editor, and the herdr server kept its pid.

## Parked findings

- 2026-11-13: `README.md` of this repository has board ids at line 68 (F003) and line 84 (B010). `./factory verify ids` finds them.
- 2026-11-13: `memory add` prints "index: 1 lines".
- 2026-11-13: `next` writes no claim for an `ask`, so two sessions can ask about the same ticket.
- 2026-11-13: the decision match needs each main word of the decision title, so a long title matches seldom.
- 2026-11-13: 4 `herdr server` processes run on this machine (pids 11431, 56783, 58414, 99113). A test instance of the app started the last one.
