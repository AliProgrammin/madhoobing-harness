# C019 local task proof

## Result

A real Claude Code work session completed F001 in an isolated project.
The task used Node built-ins to serve a greeting over HTTP.
The agent implemented the code, ran HTTP tests, committed it, reviewed it, and closed the ticket.
It marked the session goal done. The project has a clean git status.

## Fixture and launch

Project: `/tmp/C019-local-proof` (the Mac resolves this to `/private/tmp/C019-local-proof`).
Harness scaffold: `node madhoob-harness/bin/factory.mjs create /tmp/C019-local-proof`.
Scaffold version at task start: 16. No remote repository or deployment target exists.
Git identity: the user's configured identity, `aliprogrammin <haaamcar@gmail.com>`.

Authentication check: `CLAUDE_CONFIG_DIR=/Users/alihussain/.claude-work claude auth status` returned `loggedIn: true` for the work profile.
No account file or credential file was read.

Exact input is in `C019-local-brief.txt`. Launch from the fixture directory:

```sh
CLAUDE_CONFIG_DIR=/Users/alihussain/.claude-work FACTORY_SESSION=C019-local-proof claude -p \
  --permission-mode dontAsk \
  --allowedTools 'Read,Write,Edit,Glob,Grep,Bash(./factory *),Bash(node *),Bash(npm *),Bash(git *),Bash(curl *),Bash(cat *),Bash(ls *),Bash(pwd),Bash(mkdir *),Bash(kill *),Bash(sleep *),Bash(lsof *)' \
  --strict-mcp-config --mcp-config '{"mcpServers":{}}' \
  --output-format json < /tmp/C019-local-brief.txt > /tmp/C019-local-agent.json
```

The process returned exit 0. Claude reported success, 38 turns, and 132175 ms.
Session: `ceaf7862-d5f0-428b-ba3e-0b6bd8871ede`.
The scoped allowlist refused three shell command variants that used `echo` or `perl`.
The agent used permitted tools instead and completed the work without a user question.
`C019-local-agent-result.json` records these refusals and the result.

## Independent checks

- `npm test`: exit 0, four tests pass, zero failures. Three tests call the app through real HTTP.
- `npm start` with `PORT=0`: the app listened on an assigned loopback port.
- `GET /health`: HTTP 200, `{"ok":true}`.
- `GET /greet?name=Ali`: HTTP 200, `{"message":"Hello, Ali!"}`.
- `GET /greet`: HTTP 400, `{"error":"name_required"}`.
- `./factory ticket show F001`: ticket is in `done`, with all seven criteria checked, check commands, and both implementation commits.
- `git status --short`: empty.
- `.factory/state/goal-done-C019-local-proof`: exists.

The independent start check terminated its own process group and waited for exit.
The agent also stopped its own HTTP server.

## Commits

- `f589048`: F001: serve a checked greeting over HTTP.
- `102c816`: F001: drop the unused server factory export.
- `10661be`: board: progress, F001 new.

All three commits use the user's configured identity. The implementation has no co-author trailer.

## Local app proof

The UI check uses the actual Electron build and an isolated project registry.
It blocks all `credentials.md` reads before the app imports its modules.
It disables terminal startup in that observation process to protect the user's active terminals.
The actual Claude task ran through the CLI. The UI check proves board and ticket rendering separately.

The first two UI runs hit the normal update modal: the fixture carries version 16, while app resources changed to version 17 during this task.
The modal caused two check timeouts. The check now waits for the modal and dismisses it with `Not now`.
No update was applied to the proof fixture.

`node .factory/artifacts/C019-local-ui.mjs`: exit 0.
The visible board has zero open tickets and one done ticket, F001.
The ticket dialog shows the completed criteria, implementation commits, and recorded checks.
`C019-local-board.png` and `C019-local-ticket.png` show these states.
Both screenshots were inspected. Text, spacing, and contrast are clear.
The ticket body scrolls inside its dialog; its full text is in `C019-local-ui-result.json`.
The empty terminal pane is expected because this observation process disables terminal startup.
All three Electron observation processes exited. No task process remains active.

## Limits

This is a small backend task. It does not prove deployment, account login in a terminal, or frontend construction.
The root session owns cloud deployment and the matching cloud task.
The fixture remains on disk for review.
