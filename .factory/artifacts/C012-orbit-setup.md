# C012 - the Orbit setup on the cloud Harness, checked line by line on 2026-09-07

Runner i-0818afbc262c8dc99, commands over SSM as ubuntu. Each line names the command and what it returned.

| Line | Command | Result |
|---|---|---|
| The runner app is current | git merge --ff-only origin/main in /home/ubuntu/projects/madhoobing-harness, npm run build:web, systemctl restart harness-ui | at 5a3960c, active |
| Sign in and the orbit project through the link | GET https://d2s1isbdxjbrjf.cloudfront.net/login | 200, the sign-in page with the octopus icon. The board, files and artifacts of orbit are the user's screenshot of 18:59 today. |
| The Orbit clone | git status, git branch -a, git fetch | branch chore-title-orbit1 pushed, 17 remote branches fetched, deploy key works for push (branches aipick-2-login-version, aipick-8-board-backlog-filters, chore-title-orbit1 were pushed from here) |
| The harness in the clone | .factory/cli.mjs VERSION 14, .claude/settings.json wires cloud-question, cloud-guard, context-recovery and the stop engine; .factory/state holds keep-going and goal-done markers for two sessions | the hooks fired in real sessions |
| The tests | npm run ci in /home/ubuntu/projects/orbit | exit 0: typecheck, lint, actions:check, 370 tests in 32 files passed, next build compiled in 91 s. Two log lines say "connection refused" and "SMTP down": tests that prove the app survives a missing mail server. |
| The database | docker ps | factory-postgres up 2 days on 127.0.0.1:5432 |
| The dev server | tmux new-session -d -s orbit-preview 'npm run dev' | Ready in 926 ms, GET / 307, GET /login 200 |
| The Browser tab route | a scratch harness-ui on 127.0.0.1:8099 with its own user data: setup with its token, preview:navigate http://localhost:3000/login over the socket, GET /preview/3000/login | 200 text/html, the page contains Orbit1 and the password field. The proxy rewrites Origin to localhost:3000, so Better Auth's origin check passes. |
| The bridge sees orbit | ~/.factory-bridge/config.json codebases: todo, orbit, madhoobdev; journal | delivered F003 status and report to AIPICK-8 on 2026-09-06 13:27 |
| Git identity | git config --global | was "Ubuntu <ubuntu@ip-172-31-80-6.ec2.internal>", now "Factory Runner <factory@orbit.app>" |
| Memory | .factory/memory.md Try it yourself in the clone | one line added: dev server, session, database, test command, git identity, pasted images |

What was wrong and is fixed here:

- No dev server ran, so the Browser tab had nothing to show. It runs now in tmux orbit-preview.
- Commits from the clone were signed "Ubuntu <ubuntu@ip-...>". They carry the factory identity now.

What is not this ticket's to fix:

- Production Orbit is built from the local branch factory-door on the user's Mac, 50 commits not on GitHub. The runner cannot see them. Ticket C011 waits on the user's push.

The session answers a prompt, and reads a pasted image: the runner's orbit session (Claude Code, tmux orbit:0) was given the line "What is in this image? Answer in one sentence and do not change any file: /home/ubuntu/projects/orbit/.factory/artifacts/pasted/2026-09-07-1.png". It answered with a description of the pixel octopus with large white eyes, tools in its tentacles, on a dark blue background, and the stop hook ran "Checking the board" after it. The pane also showed "You've used 82% of your weekly limit" for the shared Claude login, and "Update installed - Restart to apply" for Claude Code on the runner.
