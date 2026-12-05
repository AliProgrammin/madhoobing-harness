---
id: C034
title: Clean up unused harness clones: pack, then delete group by group
milestone: 
blocked-by: []
waiting-on: How do I clean up the 34 unused harness copies on this Mac? - default: nothing changes, and every folder stays
owner: agent
waiting-since: 2026-12-08T07:47:40.893Z
needs: no-undo
tried: I listed each folder with its size and its unpushed commits. The list is in the ticket.
context: This Mac has 34 old copies of the harness repository that no project uses. They take disk space and add noise to each search. One copy, factory-todo, has 3 commits that are on no server.
options: Push, pack, then delete - I push the 3 commits, pack every copy into one archive file, then delete the folders | Push and pack only - I push and make the archive, and the folders stay | Leave them - nothing changes
recommend: Push, pack, then delete - the archive keeps a full copy of each folder, so no work is lost
asked-by: 77e2b5e0-ad42-4abb-9448-6cac6254cb72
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

