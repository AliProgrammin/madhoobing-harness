### D216 - 2026-12-02 - The review tool runs from a stable copy, never from its working folder

Type: rule

The installed command ~/.local/bin/plannotator starts /Users/alihussain/.local/share/interrogator-stable (a git worktree of the review tool at a tested commit, with its own packages and built pages). It is not in ~/.interrogator: that is the data folder of the tool. To update the tool: commit in the working folder plannotator/, check out that commit in the stable copy, run bun install, build:review and build:hook there, then start it on one plan and take a screenshot before any use. A build in the working folder is no proof: on 2026-12-02 an old package link hid 2 wrong imports there, and only the fresh copy showed the fault. Version 3f14aec (the name Interrogator inside the code) is live in the stable copy.

Supersedes: D212
