---
name: adopt
description: Put an old project or folder in order, so that its old notes, rules, decisions, tasks and folders have a place in this harness. Use when the user says "put my old notes in order", "adopt this project" or "clean up this folder structure", or when the slice old-notes is ready.
---

# Put an old folder in order

An old folder has its memory in many places: rules for three tools, a plan from spring, decisions in a chat log. The next agent reads one of them and guesses the rest. Bring what is still true to the places that every agent reads.

Two promises hold in every step. **Nothing moves before the user says yes. Nothing is deleted**: what has no new place goes to the backup.

## 1. Read, and change nothing

Write `.harness/slices/old-notes.md` first, with `**Status** working`. When the installer already wrote it, keep its facts. Then find out:

1. **What is here.** List all files, also the ones that Git ignores. Leave out installed packages and build results. Take a large folder in groups: how many, how big, last changed.
2. **What is still in use.** Search the code, scripts, build and deploy files, other projects beside this one and the scheduled jobs of the computer (`crontab -l`, `~/Library/LaunchAgents`) for each path that may move. A file that a program reads or writes is not old, whatever its date.
3. **What is still true.** Compare each rule, decision and open task with the code and with the newer notes. Write `true`, `untrue` or `cannot tell`, with the proof.
4. **What works today.** Run the tests and the commands of the README, and write the result in the slice. After the move they must give the same.

Done when each note has a new place from this table, or a reason to go to the backup:

| You find | It goes to |
| --- | --- |
| Rules for an agent, for example in `CLAUDE.md`, `.cursor/rules` or `.github/copilot-instructions.md` | `AGENTS.md`, below "Project rules". Only what this project needs and the rules above it do not say |
| A decision that still changes future work | `docs/MEMORY.md`, one line with the reason. It has a size limit, so choose |
| What the product does and for whom, the look, the safety rules | `docs/PRODUCT.md`, `docs/DESIGN.md`, `docs/SECURITY.md`, with the forms of the upkeep skill |
| An open task or plan | One slice for each result that a person can try. What the code already does is `done`, and needs no slice |
| Steps that repeat, such as a deploy | A skill `.harness/skills/project-<name>/`, with its line in "Project rules" |
| A password, a key or a token | `.harness/local/credentials.md`. Name it in the slice and never show its value. When it is also in the Git history, tell the user to change it at its service |
| Files that people or programs use | They stay. They move only when the user asked for a new folder structure |
| Old versions, finished plans, logs, copies | The backup |

## 2. Show before and after

Read the interrogator skill. Write the plan in the same slice, for a reader who forgot this folder:

- **Before** and **After**: two folder trees in text boxes, about 15 lines each, and what each folder is for.
- **What moves**: a table with one row for each move. From, to, and why. Files that go the same way are one row with their number.
- **What is not true any more**: the notes that go only to the backup, each with its proof.
- **Questions**: only what the files cannot tell you, such as which of two plans still counts.

Add the usual lines for what you decided and what cannot be undone. Set the slice to `needs you - <the result in one sentence>` and open it with `review.mjs questions`. Then wait. With a "no", set the slice to `later - the user said no on <date>` and stop. The rest of the folder is as it was.

## 3. Move, after the yes

1. **Look again.** Stop if an agent or a program writes here now. Work that was not committed belongs to the user: commit nothing of it, and leave those files out until they say what to do. When the folder has no Git, make a repository and commit it as it is, with the large files and the passwords ignored. That commit is the way back.
2. **Backup.** Copy each file that will change or leave its place to `.harness/state/install-backup/<date>/`, with the same path. For large data that only moves inside the folder, write `moves.tsv` there, with from and to, in place of a copy. Compare the number of files and their checksums before you go on.
3. **Move.** Use `git mv`, or `mv -n` for a file outside Git. Then write the lines of the new documents. Take them from the note, not from your summary of it.
   The skills that the project wrote move too. While `.claude/skills` is a folder of its own, Claude Code does not list the skills of the harness. When it is empty, run `node .harness/setup.mjs`: it makes the link to `.harness/skills`, and `/<name>` works again with the new name.
4. **Correct the paths.** Search for each old path again, in the same places as in step 1, also in links between documents and in the scheduled jobs.
5. **Prove it.** Every file of the first list is in its new place or in the backup. The tests and commands give the same result as before. `node --test .harness/test/harness.test.mjs` passes. Set `check` in `.harness/config.json` to one fast test command. When a linter or a container build reads all files, exclude `.harness/` from it.
6. **Commit** only these files, and do not push.

Then set the slice to `done` and tell the user three things: where their things are now, what you could not judge, and that the backup is theirs to delete.
