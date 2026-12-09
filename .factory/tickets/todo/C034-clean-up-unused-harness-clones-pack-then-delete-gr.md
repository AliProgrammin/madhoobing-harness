---
id: C034
title: Clean up unused harness clones: pack, then delete group by group
milestone: 
blocked-by: []
waiting-on: The 2 old harness folders in madhoob/ hold commits that are on no server, and their GitHub repositories are archived. Do I pack and delete them, or do you unarchive the repositories first? - default: the folders stay as they are
owner: agent
waiting-since: 2026-12-09T08:22:51.681Z
needs: no-undo
tried: git push to the existing remotes gave HTTP 403: the repositories are archived
context: 24 of 34 old copies are packed into one checked archive of 11 GB and deleted. madhoob/harness (8 unpushed commits) and madhoob/studio-harness (1) stay, and 3 folders in Projects/Archive/ too, factory-todo among them.
options: Pack and delete - I add the 5 folders to a second archive file, check it, then delete them | Unarchive and push - you unarchive the 3 GitHub repositories, I push, then pack and delete | Leave them - the 5 folders stay
recommend: Pack and delete - the archive keeps each commit, and the repositories stay archived
asked-by: 77e2b5e0-ad42-4abb-9448-6cac6254cb72
answer: Push, pack, then delete - I push the 3 commits, pack every copy into one archive file, then delete the folders
answered: 2026-12-09T08:12:34.790Z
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

## Answers

- 2026-12-09 How do I clean up the 34 unused harness copies on this Mac? - Answer: Push, pack, then delete - I push the 3 commits, pack every copy into one archive file, then delete the folders
