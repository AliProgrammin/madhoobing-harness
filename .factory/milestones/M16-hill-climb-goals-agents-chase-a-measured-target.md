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

- [ ] A milestone with a `target:` block gets a score history, and the stop engine pushes until the
      target is met, the score plateaus for 5 runs, or the run cap is hit.
- [ ] A case that passed before and fails now, or a target changed after its first run, stops the
      push and asks the user.
- [ ] `judge` scores screenshots against reference images with a panel that never sees the plan.
- [ ] Two `--heavy` checks never run at the same time on one Mac, and `status` shows the wait.
- [ ] A project with no target runs exactly as before.
