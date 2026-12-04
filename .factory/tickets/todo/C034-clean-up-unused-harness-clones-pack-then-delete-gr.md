---
id: C034
title: Clean up unused harness clones: pack, then delete group by group
milestone: 
blocked-by: []
waiting-on: Do you say yes for each clean-up group of the unused harness clones (Push, Pack, Delete)? A delete cannot be undone. - default: I do not remove any folder, and every folder stays as it is
owner: agent
waiting-since: 2026-12-04T12:28:39.675Z
needs: no-undo
tried: The agent read the ticket, the board and the memory on 2026-12-04. No later decision answers it.
context: Unused harness clones use disk space on this Mac. The plan packs them first, then removes them group by group.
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

