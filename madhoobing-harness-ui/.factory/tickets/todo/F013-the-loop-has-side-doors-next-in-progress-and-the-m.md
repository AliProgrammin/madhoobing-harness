---
id: F013
title: The loop has side doors - next, in-progress and the mock are not enforced
milestone: 
blocked-by: []
---

## Goal

Agents follow the loop because the CLI enforces it, not because a skill file they never read says so.

Transcript evidence (08-14/15 sessions): 14 done-moves against 3 in-progress moves; 4 `next`
calls in 24 hours against ~30 ticket moves; zero SKILL.md reads in 3,673 lines; a whole UI built
with no mock. Agents read CLI output every turn and read skills never, so the workflow must
arrive in CLI output.

## The shape

- `ticket move <id> done` refuses when the ticket never sat in in-progress, with a hint naming
  the move to make instead. An override flag exists for honest exceptions and says it was used.
- `next` names the skill for the ticket it returns: grill when open questions, design-mock when
  the ticket has a user-facing surface, verify before done. One line each, in the hint.
- `next` says "delegate this ticket" for build-type tickets, so the instruction lands at the
  moment of choice.
- A user-facing ticket carries a mock reference before in-progress; the move refuses politely
  when it is missing, same override rule.

## Done when

- [ ] done-move without an in-progress stay is refused with a hint, override flag exists
- [ ] next hints name grill/design-mock/verify at the right moments
- [ ] next tells the agent to delegate build tickets
- [ ] in-progress on a user-facing ticket asks for the mock reference
- [ ] tests cover each gate and each override

## Notes

From the transcript analysis of Agentic-lab and marketing-resarch, 2026-08-15.
