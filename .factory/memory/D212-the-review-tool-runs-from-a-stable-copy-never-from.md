### D212 - 2026-12-02 - The review tool runs from a stable copy, never from its working folder

Type: rule

On 2026-12-02 the plan page broke ('couldn't finish loading') because an agent changed the code of the review tool in the same folder that the installed command runs from. Now ~/.local/bin/plannotator starts /Users/alihussain/.interrogator/stable (a git worktree at a tested commit, with its own packages and built pages). To update the tool: test the new commit in the working folder, then check out that commit in the stable copy, run bun install, build:review and build:hook, and take a screenshot of one plan page. The backup of the old command file is ~/.local/bin/plannotator.before-stable.

Superseded by: D216
