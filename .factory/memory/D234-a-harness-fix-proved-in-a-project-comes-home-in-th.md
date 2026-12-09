### D234 - 2026-12-09 - A harness fix proved in a project comes home in the same session

Type: rule

An edit to a vendored .factory/cli.mjs is mirrored into madhoob-harness/bin/factory.mjs in the same session, because factory update rewrites a vendored copy that differs (learned on C026 in Agentic-lab). The same holds for hooks, skills and template files: the C026 durability set (board auto-commit hook, compaction recovery hook, commit-msg hook, agents/ folder) was proved in Agentic-lab on 2026-08-31 and never reached the template (B003). This project pushes to the private remote github.com/AliProgrammin/madhoobing-harness, and the old madhoob-harness and madhoobing-harness-ui repositories on GitHub are stale snapshots of 2026-08-10.

Supersedes: D037
