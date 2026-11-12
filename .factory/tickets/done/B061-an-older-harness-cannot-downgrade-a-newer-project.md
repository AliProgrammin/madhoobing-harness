---
id: B061
title: An older harness cannot downgrade a newer project
milestone: M18
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

`factory update` and `skills sync` refuse when the project's `.factory/version` is higher than the harness that runs.

## Done when

- [ ] A harness at version N refuses `update` and `skills sync` and `skills enable` on a project at a version above N, with exit 2 and a message that names both versions and what to do. Nothing is written. A test that fails first proves it.
- [ ] The same project updates as before with a harness of the same or a higher version.
- [ ] The app's update button path (the bundled harness) hits the same guard. Read `madhoobing-harness-ui/src/core/factory.ts` and name what you found.

## Notes

- Audit finding R2 (update-rollout.md H1): a version 26 harness set a version 30 project to 26 with exit 0, and then `slot` and `memory retire` failed.
- The installed app carries version 28, and 3 projects run version 30.

## Commits

- 6f165a1 C036 B060 B061 F079 board: plan approved, milestone M18, Chrome off by default
- c6aa0a6 board: progress, B060 to in-progress, B061 to in-progress
- 36f9665 B060 B061 the memory index target warns and always writes; an older harness refuses update and skills changes on a newer project (version 32)

## Checks

- 2026-11-12 green: my repro in a temp project: v32 harness refuses a v33 project with exit 2 and writes nothing; memory add at 121 lines exits 0 with the warning, ./factory verify run --heavy nice npm test exit 0, 574/574 (agent run 3); app vitest exit 0, 181/181, cmp cli mirror and diff -rq bundle: equal (my run)
