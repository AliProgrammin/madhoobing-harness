---
id: F011
title: grilling ends with one approval and a handoff line
milestone: M3
blocked-by: [F013]
waiting-on:
owner: agent
---

## Goal

Every question a new request needs is asked while the user is present, the plan gets one approval
at the end of grilling, and the agent says out loud that building starts.

## Done when

- [ ] The `grill` skill's research step checks access as well as facts: the credentials,
      accounts, services, repositories and permissions the work will need, so a missing one is
      asked for during grilling and not met mid-build.
- [ ] The `grill` skill ends with the plan in front of the user and one approval. The plan page
      the `plan-review` skill builds is shown there, not as a second stop after grilling.
- [ ] The `plan-review` skill says the same: when grilling already showed the plan and got the
      approval, it adds no second stop.
- [ ] After approval the agent prints one fixed line, `Grilling done. Moving to implementing.`,
      and the agreement says that from that line on, the agent does not stop for a question
      grilling could have asked. A question that truly could not have been asked goes through
      `ticket wait`, as today.
- [ ] The template agreement's pipeline section reads this way: one phase for interview and plan
      with one approval, then implement, then verify.
- [ ] The changed agreement and skills reach existing projects: the previous agreement hash is in
      `PRIOR_AGREEMENT_HASHES`, and `factory update` on a project made from the old template
      refreshes the agreement and both skills, proved by a test.
- [ ] `npm test` green.

## Notes

The user's words on 2026-09-02: "it should grill me and ask me while I am with it, rather than
later stopping because it did not ask enough questions". They chose one approval at the end of
grilling, not a separate plan page stop. Decision is in `.factory/memory.md`.

The `grill` skill already alternates grill, research, grill and asks once. What is missing is the
access check in research, and the ending: today step 6 writes tickets and the `plan-review` skill
is a separate stop. The agreement's pipeline (`## Plan -> implement -> verify pipeline`) lists
interview and plan as two steps with the approval on the second.

Skills live in `madhoob-harness/templates/basic/.claude/skills/`. The agreement is
`madhoob-harness/templates/basic/AGENTS.md`. This repository's own copies under `.claude/` and
`AGENTS.md` are refreshed with `node madhoob-harness/bin/factory.mjs update .` after the change.
The `writing-for-agents` skill applies to the skill and agreement text.

## Commits

- 566e26d board: M3 with F011 and F012
- 8e29c1f board: F011 waits on the user's go, park the goal-blind hook
- 872cf11 board: F013 to done, F011 in progress
- 4cef42e F011: grilling ends with one approval and a handoff line

## Checks

- 2026-09-02 green: npm test (239 pass); update . on this repository refreshed the agreement and the grill and plan-review skills from the prior shipped version
