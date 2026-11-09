---
id: C002
title: the machine: a new EC2 runner with its tools, its role and its sessions
milestone: M4
blocked-by: []
waiting-on:
owner: agent
---

## Goal

A new EC2 instance in the work account runs one harness project per tmux session, reachable
from the user's browser over Tailscale, with every tool and credential the factory needs and
none of them pasted into a file.

## Done when

- [ ] A new instance, t3.xlarge or the nearest size, Ubuntu 24.04, in the same VPC as the
      existing instances, with its own instance profile and role. Tagged `Name=factory-runner`.
      The deepseek-harness box is untouched.
- [ ] The role allows SSM and the deploy of Orbit's staging, and nothing on the deepseek box's
      role beyond SSM. Bedrock is not on it.
- [ ] Installed: node 22 or later, git, gh, Docker, tmux, ttyd, Playwright with Chromium, the
      AWS CLI, Tailscale, Claude Code. `claude --version` and `npx playwright --version` print.
- [ ] Tailscale is up and ttyd serves the tmux sessions on the tailnet address only, behind a
      login. No port of ttyd is open to the internet.
- [ ] The user's credentials are placed by the user: the Claude setup-token, a GitHub machine
      user token, the Tailscale auth key. Each is recorded with `ticket wait` and named by where
      it goes on the machine; none is read, printed or written by the agent.
- [ ] Orbit is checked out on the machine as a harness project in cloud mode, in a tmux session
      named `orbit`, and a scratch ticket built there end to end with the Stop hook pushing it.
- [ ] `.factory/memory.md` "Try it yourself" names the tailnet address and the session names.

## Notes

The account has four instances today; the deepseek-harness box (`i-0b49f84491da61473`,
t3.large, role `dsh-harness-role`) serves live DeepSeek Harness web instances and stays as it is.
SSM works on it through its instance profile with no key, which is the mechanism this machine
uses too. The user chose a new instance on 2026-09-03. Credentials are never in the repository:
`.factory/credentials.md` is the user's and is not read.
- 2026-11-09 Cancelled in the hygiene review: D113 (2026-10-02): the cloud runner is likely destroyed and its setup is dropped. The wait (aws login, Claude login on the runner) cannot pass.

## Commits

- ce4653c board: C002 waits on the user's three credentials
- 25f7dc6 board: C002 names where each credential goes; runner in Try it yourself
- 1344082 board: C002 waits only on the Claude login in the session
- 40504ba board: C002 waits on aws login and the Claude login
