---
id: F003
title: Cursor CLI runs the harness
milestone: M1
blocked-by: [F001]
waiting-on:
session: 7c459554-574b-46dd-9145-02b98c7fba38
---

## Goal

An agent running under `cursor-agent` in a harness project gets pushed back into board work when it
tries to stop.

## Done when

- [x] `.factory/hooks/cursor.mjs` reads Cursor's `stop` hook payload, calls the engine, and returns
      `followup_message`.
- [x] `.cursor/hooks.json` ships in the template and wires `stop` to the adapter.
- [x] The adapter's continuation budget sits below Cursor's own `loop_limit`, which defaults to 5,
      so our polite hand-back prints before Cursor's cut-off.
- [x] A deliberate, recorded decision on what a `say` does here: Cursor has one channel, so a soft
      note costs a whole turn. Either it is worth it or it is dropped - not left to chance.
- [x] Watched live: `cursor-agent` in a scratch project stops, the hook returns a followup, and the
      agent does the named work.
- [x] `npm test` green.

## Notes

`cursor-agent` is already installed on this machine, and `~/.cursor/hooks.json` already registers
all 13 hook events for an unrelated tool - so read it before writing, and merge rather than
replace.

Cursor's `stop` hook receives `status` and `loop_count`, and returns `followup_message`, which the
docs describe as submitted automatically as the next user message, for loop-style flows. That is
our push, exactly.

Cursor staff confirmed in April 2026 that the CLI fires `beforeShellExecution`,
`afterShellExecution`, `afterFileEdit`, `postToolUse`, `stop` and `sessionStart`, while
`afterAgentResponse` and `afterAgentThought` still do not fire in the CLI.

Two things unverified, to settle while building: whether `preCompact` fires in the CLI, and whether
a project-level `.cursor/hooks.json` is honored or only the global file. If only the global file is
read, this ticket needs a different install path and F005 must know.

Cursor reads AGENTS.md and CLAUDE.md at the project root, so the agreement half needs nothing.

### Findings (2026-10-20, cursor-agent 2026.09.26-dd393fe)

- Project-level `.cursor/hooks.json` is honored. Watched live: the stop hook in the project file
  ran with `loop_count: 0` and returned the followup. F005 needs no other install path.
- `preCompact` fires in the CLI. The code answers a server `preCompact` request and runs the
  preCompact hooks (`trigger`, `context_usage_percent`, `user_message` back). Not watched live: a
  short run does not fill the context. The harness does not use it yet.
- `cursor-agent -p` (print mode) fires no stop hook. The print loop has no stop call; only the
  interactive TUI runs it. Watched: a `-p` run ended with no hook log. The live proof ran the TUI
  under tmux.
- Cursor also loads the hooks in `.claude/settings.json` (source "claude-project") and maps
  Stop to stop, PreToolUse Bash to Shell, SessionStart to sessionStart. It turns a Claude
  `{decision: "block", reason}` into `followup_message`, with no loop limit. So `claude.mjs` exits
  silent when the payload has `cursor_version`. Otherwise both adapters spend the same budget.
- The shell of a Cursor session has `CURSOR_CONVERSATION_ID`, equal to the hook's `session_id`.
  The CLI now reads it, so tickets and `goal done` are per session under Cursor.
- Cursor's `loop_count` counts followups until a real user message. The default `loop_limit` is
  5: the hook is skipped when `loop_count >= 5`.
- The stop payload has `status`: completed, aborted or error. An error stop gives no error text,
  and Cursor ignores the hook's answer there. The adapter calls `factory session limited` on it.

### Decision: what a `say` does under Cursor

Dropped, with one exception. The stop hook has only `followup_message`, and each followup is a
whole turn. Waiting lines and the soft notes are dropped: the agent reads the same facts from the
board. The spent-budget hand-back is kept and sent as the last followup, so the agent reports the
state it leaves. Budget: 4 pushes, then the hand-back as the fifth followup, below Cursor's
limit of 5. When progress resets the engine's budget but Cursor's count reaches 4, that followup
carries the hand-back text.

### Live proof

Scratch project from `factory create`, ticket F001 "Write hello.txt". Command:
`tmux new-session -d -s f003cursor "cursor-agent --force --trust --model auto 'Run ./factory next once
and read its output. Then end your turn at once. Do not build anything in this turn.'"`

- Turn 1: the agent ran `./factory next` and said "Stopping here as requested."
- Stop 1 payload: `"status":"completed","loop_count":0`. cursor.mjs answered
  `{"followup_message":"The board still has unblocked work: F001 - Write hello.txt. ..."}`.
  claude.mjs got the same payload and wrote nothing.
- Turn 2 (the followup): the agent moved F001 to in-progress, wrote `hello.txt` with
  `hello from cursor`, moved F001 to done, ran `factory report` and `goal done`.
- Stop 2 (`loop_count: 1`): allowed, by the `goal-done-<conversation id>` marker.
- F001 carries `session: e93952dc-...`, the conversation id, from `CURSOR_CONVERSATION_ID`.

### Parked

- Cursor also runs `board-commit.mjs` and `verify-reminder.mjs` on stop, `cloud-guard.mjs` on each
  shell call, and `context-recovery.mjs` on every sessionStart (Cursor ignores the `compact`
  matcher). None of them was checked against Cursor payloads.
- `init` in a repository that already has `.cursor/hooks.json` leaves it and does not merge the
  stop entry in. Codex has the same gap.

## Checks

- 2026-10-20 green: nice npm test - 558/558 pass, live: interactive cursor-agent in a scratch project; stop hook returned followup_message and the agent did F001

## Commits

- a2a07ed board: progress, F003 to in-progress
- c1f9aeb F003 Cursor CLI runs the harness; harness version 25
- 52c4985 F003 Bundle harness version 25 into the app build
- eea2392 F003 board: in review
