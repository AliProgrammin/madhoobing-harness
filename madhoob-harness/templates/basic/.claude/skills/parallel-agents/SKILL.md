---
name: parallel-agents
description: Run several agents side by side on one machine without collisions in ports, stacks, databases, processes, commits or disk. Use it before you spawn a second agent that builds, tests or merges. Use it again to merge their work.
menu: several agents side by side, without collisions in ports, stacks or commits
order: 11
optional: true
harness: true
---

# Parallel agents

Agents on one machine share its ports, its Docker, its databases, its disk and often one
checkout. Each rule below cost a rerun in a real project. Put the rules into each brief.

## Before you spawn

`./factory next` lists `alsoReady`: the other free tickets of the goal. Start an agent for each
one that touches other files than the ticket you build. While an agent runs, the stop hook gives
you the list one time.

When tickets have a `touches:` line, `next` marks each ready ticket `free`, `overlaps <ids>` or
`unknown`. `free` is about files only. A shared deploy, a shared database migration or a shared
port is still your judgement. Start each `free` ticket. Judge each `unknown` ticket yourself.

1. Give each agent a slot: `./factory slot take --as <agent-name>`. Put the number in its
   brief. `.factory/project.md` turns a slot into ports and names, for example
   `web = 3000 + slot * 10`. When the project has no such rule yet, write one there first. Use the same rule for the
   stack name and the database name.
2. Split the work by surface and name the files each agent owns. Two agents in one file always
   conflict.
3. Tell each agent with a new worktree to check its base first. A new worktree can start at an
   old commit. Compare `git merge-base HEAD main` with `git rev-parse main`, and reset to main
   when they differ.

## Rules for each agent

- Use only your slot's ports, stack name, database and output folders. Never reuse a server or
  a stack that another agent started.
- Put your slot in the name of each stack and container you start, for example
  `orlan-slot2-postgres`. Then you can find and stop your own, and only your own.
- Never stop, restart or remove a shared database or another agent's container or process.
- Never kill by pattern. Under Claude Code the command guard refuses `pkill -f`, `pkill <name>`
  and `killall` in every mode. It covers the main agent and its subagents. Stop only a process
  you started, by its PID: `kill <pid>`. Keep the PID at the start, for example with `$!`.
- Never wait with `until ! pgrep -f "<text>"`. The loop's own shell has that text, so it never
  ends. Wait on the result of the job: `wait <pid>`, or the runtime's background-job notice.
- In a shared checkout, commit only your paths: `git commit -m "<msg>" -- <paths>`. A plain
  `git commit` takes the files that another agent staged.
- Do not install dependencies in each worktree when the project allows a link to the main
  checkout's dependencies. Each install can take gigabytes.
- Check the free disk space before a build: `df -h`. A full disk stops Docker for every agent.
- Run heavy checks through `./factory verify run --heavy`. It waits for a free place, so the
  machine runs only as many as `heavy:` in `.factory/config` allows.
- When your work ends, stop each container, server and process you started, and give the slot
  back: `./factory slot free --as <agent-name>`.

## While they run

- When one agent must wait for another, split the briefs again.
- When an agent stalls or dies, send it one message, then respawn it once, then do the work
  yourself. One lost agent does not end the delegation. Do not wait to ask the user about it.
- When the runtime cannot resume a background job, run the work in the foreground.

## Merging back

1. Merge or cherry-pick one agent's work onto main at a time.
2. Install the dependencies again, then run that agent's tests on main. Two branches that pass
   alone can break main together.
3. Resolve a conflict by keeping the behavior of both sides. Check that moved code still has
   the change of the other branch.
4. Run `git status --short` before the commit, so that no changed file stays out of it.
5. Remove a finished worktree as soon as its work is on main: `git worktree remove <path>`.
