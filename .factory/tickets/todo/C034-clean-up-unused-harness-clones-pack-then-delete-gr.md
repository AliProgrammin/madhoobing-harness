---
id: C034
title: Clean up unused harness clones: pack, then delete group by group
milestone: 
blocked-by: []
waiting-on: Do you say yes for each clean-up group of the unused harness clones (Push, Pack, Delete)? A delete cannot be undone. - default: I do not remove any folder, and every folder stays as it is
owner: agent
waiting-since: 2026-12-04T12:28:39.675Z
needs: no-undo
tried: The list of folders with their size and their unpushed commits is in the ticket.
context: This Mac has old copies of the harness repository that nobody uses. They take disk space and confuse the search. The clean-up has 3 groups: push what has commits that are not on GitHub, pack the others into one archive file, then delete the folders. A deleted folder does not come back.
options: Push and pack, then delete - I push each copy that has commits, pack the others into one archive, and delete the folders after both passed | Push and pack only - nothing is deleted, and the folders stay on the disk
recommend: Push and pack only
asked-by: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

The 34 unused harness clones from the Agent Setup Audit v6 (section 4) are saved where they hold real work, then removed, and the 12 kept folders are never touched.

## Done when

- [ ] Push group (2 old harness repos): pushed to their existing GitHub remotes, then deleted.
- [ ] Client and other work (Repo and Pack groups, 16 folders): a local zip without node_modules, opened to check, then the folder deleted. Nothing goes to a new GitHub repo (D137).
- [ ] Delete group (15 folders): git worktrees removed with `git worktree remove`; `rota/backend` loses only its second `.factory/`.
- [ ] Each group runs only after the user's yes for that group.

## Notes

Source: `~/beyon-graphify/artifacts/2026-11-01--agent-setup-audit--obj0/agent-setup-audit.html`, section 4. A folder with commits that are not pushed or files that are not committed is saved first. factory-todo has 3 commits that are not pushed: check first.

