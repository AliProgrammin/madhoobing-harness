---
id: F132
title: A ticket that an owner can read cold
milestone: M27
blocked-by: []
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

The owner understands a ticket with no question to the agent, and knows how to try the result.

## Done when
- [ ] A new ticket has the parts "For whom and why" and "How to try it".
- [ ] The move to in review or done refuses a ticket with template text, with an empty "How to try it", or with a proof file that is not on the disk. The message says what to write.
- [ ] A new ticket whose title is a file name, a code or an id gets a warning.
- [ ] `show <id> --short` prints the short form: title, for whom and why, how to try it, the proof. `--json` gives the same fields.
- [ ] Old tickets still move: the refusals apply to tickets made after this version, and an old ticket gets a warning only.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Commits

- 91cea82 F132: plan approved - dream run 1, milestone M27 and its tickets
- f83428f F132: M27 CLI - a ticket an owner reads cold, proof on request, where we are, the milestone check, the known mode, Later, stalled sessions, and the sent-page line
- 8ebe504 F132 F135: the ticket check that is off shows in the move, the changes log, the report and status; the milestone check holds only milestones of this version
