---
id: F063
title: Roll the new harness out to the 8 harness projects
milestone: M15
blocked-by: [F062]
waiting-on: Can you start one red-team-review run on atlas-platform? The skill text says that only the user starts that skill. - default: I do not start the skill, and the ticket stays open until the report exists
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
tried: The skill is installed. An agent cannot start it: its text forbids that.
waiting-since: 2026-12-04T12:28:40.069Z
needs: limit
context: The red-team review is a skill that attacks a project as an outside reviewer and writes a report. Its own text says that only you can start it, so no agent starts it. The harness needs one real run on atlas-platform to prove that the skill works after its last change.
yes: You type /red-team-review in a session of atlas-platform. I then read the report and close this work
asked-by: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

All 8 projects in the harness app run the M15 harness, with their own rules safe in `.factory/project.md`.

## Done when

- [x] `factory update --dry-run` on each of the 8 projects says "refreshed" or "already current" for the agreement, never "kept as yours".
- [x] Agentic-lab's own lines and igrafx-trial's own lines sit in their `.factory/project.md`, with no line lost (diff checked).
- [ ] Each project lists `red-team-review`. One run on atlas-platform gives a saved report.
- [x] A project with uncommitted work or a live session is not touched until it is clean.

## Notes

Projects: Agentic-lab, orlan-claude, beyonway-surf, igrafx-trial, workvivo, atlas-platform, cg-dev, rota. Use the `harness-rollout` skill for the 2 edited agreements. Each change is a commit in that project, which git can undo.

## Rollout of 2026-11-12

The user said: update all and install the new version. Version 39 is in 9 projects: Agentic-lab
7ca4e84f, orlan-claude d59ce76c, docker-manged-agent f6da7a3, igrafx-trial 2c71a47, beyonway-surf
0e8331b, atlas-platform 4a298ad (branch dev), cg-dev 6ec0af9, orlan-codex 5ae7831, my-marketing
(no git). workvivo and rota are not on this machine.

- Each project has a backup in `.factory/state/update-backup-2026-11-12`. my-marketing has it in
  `~/Desktop/my-marketing-harness-backup-2026-11-12`.
- A second dry-run on each project says "already has this harness's CLI and skills".
- No project line was lost in the 8 git projects. In my-marketing, update dropped 5 hand-listed
  skill lines from the agreement. They are back, word for word, in its `.factory/project.md`.
- Each project: `next --peek` exit 0 and the stop hook exit 0.
- The user's own work stays uncommitted in each project. Only harness paths are in the commits.
- The app: `npm run dist` exit 0 through the heavy queue, signature check exit 0, installed in
  /Applications, old copy kept as Harness-backup-2026-11-12-v33.app. The herdr server kept its pid.
- Open: one run of `red-team-review` on atlas-platform. Only the user starts that skill.

## Commits

- 4e57b11 M15 board: milestone and tickets F059-F063
