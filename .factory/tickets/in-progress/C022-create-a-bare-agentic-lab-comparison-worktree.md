---
id: C022
title: Create a bare Agentic Lab comparison worktree
milestone:
blocked-by: []
waiting-on: The Desktop worktree was externally renamed from agentic-lab to agentic-lab-worktree during setup. Confirm whether to keep the new name before repairing its Git link and finishing cleanup.
owner: agent
session: 01a0872b-bf21-7ba2-bcbf-43b49f002cd5
---

## Goal

Create a Desktop worktree for a bare Claude comparison and a natural prompt from the current Agentic Lab platform plan.

## Done when

- [ ] Desktop/agentic-lab has its own branch from a recorded source commit.
- [ ] The comparison has no development harness, copied credentials, or active agent configuration. Product engine code remains intact.
- [ ] The launch command disables Claude customizations and inherited Git hooks without changing shared Git settings.
- [ ] The prompt reflects the platform plan, current progress, user style, and separate-environment limits.
- [ ] The original checkout is not edited or switched. Setup checks pass.

## Notes

Use current committed code, not a pre-implementation historical baseline. The September 10 platform overhaul is the prompt scope. Preserve the separate Sure/Batelco studio work and product DeepSeek Harness runtime. No implementation, deployment, model run, account copy, or shared service mutation is requested.
