---
id: C005
title: one agreement without conflicting rules
milestone: M1
blocked-by: []
waiting-on:
---

## Goal

The always-loaded agreement and the skills it names give one answer to each question about
waiting, scope and completion. An agent that reads them all finds no rule that contradicts another.

## Done when

- [ ] The verify skill no longer says "never sit blocked on it" or that a later pass catches a
      lost verifier. It says: keep working on independent tasks while the verifier runs, then
      collect its result and act on it before you declare the boundary done.
- [ ] The pre-handoff rule in the agreement says to take the other work in the current goal
      before asking, not "everything else on the board".
- [ ] The agreement holds the common completion rule once: an owned job or review stays pending
      until its result is collected, and a wait timeout or turn pause is not completion. Text
      that names one host's notification flow lives in that host's hook message, not here.
- [ ] The template agreement has one "How you write" section. The simple-english skill's block
      no longer duplicates it when the skills region renders.
- [ ] `.factory/memory.md` marks the superseded wait rules from B010 as history, with the date
      and the decision that replaced them.
- [ ] `npm test` in `madhoob-harness` is green. The agreement lock and the region tests still
      pass after the template and the rendered root `AGENTS.md` change together.

## Notes

The root `AGENTS.md` is the template plus the rendered skills region, byte for byte. Edit
`madhoob-harness/templates/basic/AGENTS.md` and the skill files under the template, then let the
factory render the root. The audit that found the conflicts is
`.factory/artifacts/harness-plan-2026-09-05.md`, section "Instruction repairs". Items 1, 2, 3,
5 and 6 of that section are in scope. Items 7 and 8 are not: no cross-account audit and no
review of every absolute rule in this pass.

## Commits

- 0016f29 board: C005 new
- 3bfc718 board: the work-loop repair goal - C005 filed, B001 and F001 criteria updated, C001 and B011 re-ordered
- b181114 C005: one agreement without conflicting rules

## Checks

- 2026-09-05 green: cd madhoob-harness && npm test
