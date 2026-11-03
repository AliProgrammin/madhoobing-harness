---
id: F063
title: Roll the new harness out to the 8 harness projects
milestone: M15
blocked-by: [F062]
waiting-on: Commit the update in beyonway-surf, cg-dev, workvivo, atlas-platform and rota, and update orlan-claude, igrafx-trial and Agentic-lab over their uncommitted harness files? - default: commit the 5, leave the 3 as they are
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

All 8 projects in the harness app run the M15 harness, with their own rules safe in `.factory/project.md`.

## Done when

- [ ] `factory update --dry-run` on each of the 8 projects says "refreshed" or "already current" for the agreement, never "kept as yours".
- [ ] Agentic-lab's own lines and igrafx-trial's own lines sit in their `.factory/project.md`, with no line lost (diff checked).
- [ ] Each project lists `red-team-review`. One run on atlas-platform gives a saved report.
- [ ] A project with uncommitted work or a live session is not touched until it is clean.

## Notes

Projects: Agentic-lab, orlan-claude, beyonway-surf, igrafx-trial, workvivo, atlas-platform, cg-dev, rota. Use the `harness-rollout` skill for the 2 edited agreements. Each change is a commit in that project, which git can undo.

## Commits

- 4e57b11 M15 board: milestone and tickets F059-F063
