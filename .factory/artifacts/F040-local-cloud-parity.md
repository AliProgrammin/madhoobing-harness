# Local and cloud Harness parity

- The local proof project and cloud proof project both use Harness version 17.
- Both contain the factory launcher, `.factory/cli.mjs`, `.factory/config`, Claude skills, Codex hooks, the OpenCode keep-going plugin, AGENTS.md, and CLAUDE.md.
- Direct projects under `/home/ubuntu/projects` use `mode: local`. They ask questions in the active terminal, like the macOS workspace.
- Unattended copies under `/home/ubuntu/factory-projects` use `mode: cloud`. The bridge points only to these copies.
- Interactive and unattended copies have separate git worktrees and Harness state. Existing development environment files remain linked and do not provide database isolation.
- The cloud Harness source is `fec8da1`. Its typecheck, 87 unit tests, build, production dependency audit, HTTPS login, and real proof board passed.
- The local macOS package passed strict signature checks and 14 packaged-app checks. The installed app archive hash matches the new build. Its existing Herdr process IDs survived the app replacement.
- The prior local app is recoverable from `/Users/alihussain/Library/Caches/Harness-M9-Y87C4b/Harness-old.app`.

The cloud proof board shows F001 in Done with its checks, commits, review, and evidence. The UI observation used an isolated login and disabled terminal startup. The task itself ran through the real cloud Claude work account and real Harness CLI.
