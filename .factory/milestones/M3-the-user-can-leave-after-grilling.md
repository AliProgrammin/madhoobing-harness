---
id: M3
title: The user can leave after grilling
requires: [F013, F011, F012]
---

## Goal

The user answers every question while they are at the keyboard, approves once, and walks away.
The work runs without them, and when they come back a few plain bullets say where it stands.

## Ships when

- [x] A new request is grilled to the end while the user is present: grill, research and access
      check, grill again, then the plan and one approval.
- [x] After that approval the agent prints one line saying grilling is done and building starts,
      and never stops later for a question grilling could have asked.
- [x] Each finished ticket produces a short plain progress report, printed in the chat and kept
      in `.factory/progress.md`.
- [x] Existing projects receive the changed agreement and skills through `factory update`.
- 2026-11-09 Closed in the hygiene review: all tickets done or cancelled.

## Why

Decided on 2026-09-02. The user said: grill me while I am with it, not later. A stop after they
leave costs a whole round trip, because nobody is there to answer. And the tickets are too
technical to read as a status: they want "you asked for this, here is where it is" in bullets.

Proof rounds: 2

## Parked findings

From the M3 blind verification on 2026-09-02:
- `update` can print both "AGENTS.md rewritten" and "kept as yours: AGENTS.md" in one result.
- A project that edited its own agreement gets the new skills but keeps its old pipeline text,
  and the divergence notice does not say which sections changed.
- Once, text-mode `update` reported the CLI refreshed right after `--json` said current. Not
  reproduced in five runs.
- `create` leaves `core.hooksPath` unset until the first `update`, which then reports "updated".
