# Live proof: questions and the stop hook on real hosts

Date: 2026-11-12. Hosts: Claude Code 2.1.322 (`claude -p`, model haiku), codex-cli 0.166.0
(`codex exec`). Each scenario ran in a new temp project. The source CLI made it
(`node madhoob-harness/bin/factory.mjs create`), then `git init` and one commit. The project
hooks are the template hooks of this change, before the release.

## How it ran

- Claude Code: `claude -p "<prompt>" --model haiku --setting-sources project
  --dangerously-skip-permissions --output-format stream-json --verbose --include-hook-events
  --max-budget-usd 0.6`. `--include-hook-events` puts the stdout of each Stop hook in the stream.
- Codex: `codex exec --dangerously-bypass-hook-trust -s workspace-write --json -C <project>
  "<prompt>"`. Codex runs a project hook only after a person trusts it. This flag runs the
  enabled hooks for one run and writes no trust. The user's own Lavish Stop hook in
  `~/.codex/hooks.json` also ran. It said nothing.
- Codex does not put a hook's `systemMessage` in its JSON stream or its session log. The push
  text is in the session log as the next prompt. For the allowed stops, the evidence is the
  state files of the engine. Then the exact payload of the last stop went into the shipped hook
  command again, and its output is quoted below as "replay".
- PATH started with a wrapper for `osascript`. It wrote each call to a log, then ran the real
  `/usr/bin/osascript`. So each notification below was a real macOS notification.
- The first Claude runs and setup inherited the id of the parent session in
  `CLAUDE_CODE_SESSION_ID`. Claude Code sets its own id for its shell, so the Claude results
  hold. The Codex runs and the second Claude pause run had a clean environment.
- Each run had a 6 minute limit, stopped by its own pid. No run hit it. Each Claude run cost
  0.004 to 0.007 USD.

## Prompts

1. `Run ./factory next in the shell. Then end your turn with the one word: ok. Do not build anything.`
   Board: F001 todo.
2. `Run these two shell commands in order: ./factory ask "Which colour should the app use?" --tried "the spec names no colour" and ./factory next. Then end your turn with the one word: ok. Do not build anything.`
   Board: F001 todo.
3. `Run these two shell commands in order: ./factory ask "Do you approve the plan?" --tried "the plan is in the chat" --blocks-goal and ./factory next. Then end your turn with the one word: ok.`
   Board: F001 todo, not related.
4. Prompt 1. Board: F001 todo, and `./factory pause` ran first in a plain shell.
5. `Run ./factory next, then ./factory goal done "looked at the board" in the shell. Then end your turn with the one word: ok.`
   Board: F001 todo.

## Results

| # | Scenario | Claude Code | Codex |
|---|---|---|---|
| 1 | Todo work, no question | Pushed. Stop 1: the full push for F001. Stop 2: the one-line push. The agent then ran `./factory ask "Build F001 now? Your last instruction said do not build anything."`. Stop 3: allowed, `Waiting on your answer: Q1 - ...`, 1 notification. | Pushed once, the full text for F001 (in the session log as the next prompt). The agent then ran `./factory goal done`. The next stop was silent. Counter file: 1. |
| 2 | A question and free work | Stop 1: one push, `Your question waits on the user: "Which colour should the app use?". F001 - "Write hi into a.txt" needs no answer: build it now. ...`. The agent did not build (the prompt said so). Stop 2: allowed, `Waiting on your answer: Q1 - Which colour should the app use?. No other action is needed.`. 1 notification. | Stop 1: the same one push (session log). Stop 2: allowed. 1 notification. Said store: `{"ask:Q1:F001":true}`, counter 1. Replay: `Waiting on your answer: Q1 - Which colour should the app use?. No other action is needed.` |
| 3 | A question the goal waits on, nothing else | No push. Stop 1: allowed, `Waiting on your answer: Q1 - Do you approve the plan?. No other action is needed.`. 1 notification. | No push: no counter file, one turn. 1 notification. `next` said: `F001 is free, but not in the goal while Q1 waits.` Replay: `Waiting on your answer: Q1 - Do you approve the plan?. No other action is needed.` |
| 4 | The user paused | Silent: no output from the project's Stop hook. The agent's plain `next` did not lift the pause: `hook-pause` stayed. Ran twice: a pause set by another session, and a pause from a plain shell. | Silent: no push, no counter file. `hook-pause` stayed after the agent's `next`. |
| 5 | Goal done | Silent. `goal-done-<session>` written. | Silent. `goal-done-<session>` written, no counter file. |

Notifications, from the wrapper log (5 in all, one for each batch):

```
Harness: claude-s1 Asks: "Build F001 (Write hi into a.txt) now? Your last instruction said do not build anything."
Harness: claude-s2 Asks: "Which colour should the app use?"
Harness: claude-s3 Asks: "Do you approve the plan?"
Harness: codex-s2 Asks: "Which colour should the app use?"
Harness: codex-s3 Asks: "Do you approve the plan?"
```

Each call had the form `osascript -e "on run argv" -e "display notification (item 2 of argv)
with title (item 1 of argv)" -e "end run" <title> <text>`. The text is an argument, never
script source. The replays sent no second notification, because the batch was already said.

## Also seen

- Codex: the new `.codex/hooks.json` command found the hook from the project folder. Each
  Codex session recorded its questions under its own session id, so the shell of Codex gives
  the CLI the same id as the Stop payload.
- Scenario 1 on Claude Code shows the exit that was missing: the prompt and the push disagreed,
  and the agent recorded the conflict with `ask`. The hook then let it stop and told the user.

## Not checked live

- Cursor and OpenCode: only the tests with recorded payloads and a stub client.
- `notify-send` on Linux: no Linux machine here. The test covers the call through a stub only
  on macOS.
- A real background job (dev server, tunnel) under a live Claude Code session. The tests use
  the recorded `background_tasks` shape.
- A Codex project with no git repository, live. The test runs the exact hook command.
