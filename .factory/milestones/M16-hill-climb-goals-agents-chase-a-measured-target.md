---
id: M16
title: Hill-climb goals: agents chase a measured target
requires: [F064, F065, F066, F067, F068, F069]
---

## Goal

An agent can work for days toward a measured target, stops by itself when the score stops to
improve or an old win breaks, and costs nothing when no target is set.

Source: Theo, "How To Give Claude Unlimited Usage" (28 Oct 2026), and the plan page
`.factory/plans/hill-climb-goals.html`. Defaults and order: D137. Starts after M15.

## Ships when

- [x] A milestone with a `target:` block gets a score history, and the stop engine pushes until the
      target is met, the score plateaus for 5 runs, or the run cap is hit.
- [x] A case that passed before and fails now, or a target changed after its first run, stops the
      push and asks the user.
- [x] `judge` scores screenshots against reference images with a panel that never sees the plan.
- [x] Two `--heavy` checks never run at the same time on one Mac, and `status` shows the wait.
- [x] A project with no target runs exactly as before.
- 2026-11-09 Closed in the hygiene review: all tickets done or cancelled.

## Parked findings

From the blind verification on 2026-11-03 (`.factory/artifacts/verify-M16.md`):

- The run that causes a plateau or cap stop exits 0. Only the next call exits 1.
- A session that only ran `target run` (no ticket, no `goal continue`) can run `goal done` while
  the target is not met.
- `judge/score.mjs` reads from the first `{` to the last `}`. A judge answer with a brace in its
  reasoning fails with "holds no JSON object".
- `./factory skills list` inside a project does not show the optional skills, so a user there
  cannot see that `judge` exists.
- `status` shows nothing for a check that waits for the heavy lock right now.

Proof rounds: 1

## Evidence

- 2026-11-03 .factory/artifacts/verify-M16.md - Blind verification round 1: 4 of 5 lines hold; regression stop fails
- The `next` text for a target wait still repeats the id: "M1 waits on you: M1 target ...".

Retest after B056-B058 on 2026-11-03: a regression stops the climb, `status` lists the wait, and
the stop hook stays quiet. `nice npm test`: 610 pass. App bundle: skills-check 23/23,
update-check 40/40.
