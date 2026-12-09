# Madhoobing Harness

A file-based work loop for AI coding agents. The agent takes tickets off a folder-based board,
builds, verifies blind, and commits - and every fact it needs to keep going lives on disk, so a
lost context or a killed terminal costs nothing.

![Architecture](architecture.svg)

The full audit version - the turn lifecycle, what is deterministic versus model judgment, and
where the agent can deviate - is [`architecture.html`](architecture.html). Open it in a browser.

## Install

You need Node 18 or newer and git. You need no account or login. Nothing installs globally - the
harness copies itself into each project.

Create a new project:

```
npx github:AliProgrammin/madhoobing-harness create my-project
```

Add the harness to a repository that already exists:

```
cd my-existing-repo
npx github:AliProgrammin/madhoobing-harness init
```

From then on the project is self-contained. Inside it, everything goes through the vendored copy:

```
./factory next        # what should I work on?
./factory help        # everything else
```

Later, refresh a project's vendored CLI and skills from a newer harness:

```
npx github:AliProgrammin/madhoobing-harness update
```

If you have this repository cloned, the same commands work without npx:

```
node madhoob-harness/bin/factory.mjs create my-project
```

Note for Windows: the `./factory` shim is a shell script. Use WSL or Git Bash, or call
`node .factory/cli.mjs` directly.

## Claude Code, Codex, OpenCode and Cursor

The harness runs on four hosts today. Each reads the same agreement, `AGENTS.md`. Each gets the
same stop decision, `.factory/hooks/engine.mjs`, through an adapter for that host. `create`, `init`
and `update` wire Claude Code always, and wire Codex, Cursor and OpenCode when their command is on
`PATH` or requested with `--hosts`. Shared PreToolUse command guards (`guard-engine.mjs`, including
`pkill`, heredocs and `checks: remote`) and compaction recovery (`recovery-engine.mjs`) run on
Claude Code, OpenCode, and Codex. Single-process Stop handling (`stop-runner.mjs`, including
`board-commit.mjs` and `verify-reminder.mjs`) runs on Claude Code; Cursor gets the stop decision
and the agreement rules.

| Host | Reads the agreement | Hooks and plugins | What you must do |
|---|---|---|---|
| Claude Code | `CLAUDE.md` imports `AGENTS.md` | `.claude/settings.json` runs `stop-runner.mjs` on Stop, `cloud-guard.mjs` on PreToolUse, `context-recovery.mjs` on SessionStart | Nothing. |
| Codex | `AGENTS.md` | `.codex/hooks.json` runs `codex.mjs` on Stop, `codex-guard.mjs` on PreToolUse, `codex-recovery.mjs` on SessionStart | Trust the hooks: run `/hooks` in Codex once, and again after any edit to the scripts. Untrusted hooks do not fire and say nothing. |
| OpenCode | `AGENTS.md` | `.opencode/plugins/keep-going.js` answers `session.idle`, guards tools on `tool.execute.before`, and injects board context on `experimental.session.compacting` | Run the OpenCode app or `opencode serve`. A one-shot `opencode run` exits before the pushed turn starts. |
| Cursor | `AGENTS.md` | `.cursor/hooks.json` runs `.factory/hooks/cursor.mjs` on stop | Use `cursor-agent` in a session. A one-shot `cursor-agent -p` run fires no stop hook. |

Claude Code and Codex block the stop, and the reason becomes the next turn. OpenCode starts a
fresh turn with the reason as its prompt. Cursor sends the reason as the next user message. The
engine stops after six pushes that moved nothing. On OpenCode that budget is the only cap, because
the host has none of its own. Cursor allows five follow-ups in a row, so its budget is four.

Any other host reads the agreement and gets no stop decision. There, the rules are the only loop.

If the project already has its own agreement, the harness adds a read instruction for
`.factory/working-agreement.md`. Read a referenced skill from `.claude/skills/` when the current
host does not list it.

Refresh an existing project from this checkout:

```sh
node madhoob-harness/bin/factory.mjs update /absolute/path/to/project --dry-run
node madhoob-harness/bin/factory.mjs update /absolute/path/to/project
```

The update refreshes unedited harness files and keeps project edits as `kept-yours`. Read those
files before you call the migration complete. Start a new agent session after the update, because
a running session loaded the old files.

## Layout

```
madhoob-harness/        the harness itself
  src/                  the 16 domain CLI modules compiled into bin/factory.mjs
  bin/factory.mjs       the built CLI, copied into every project it creates
  templates/basic/      AGENTS.md, .claude/skills/, the hooks, .gitignore
  templates/marketing/  an overlay on basic for marketing work
  scripts/              the release, hash, build and measurement scripts
  docs/                 how the harness is measured
  test/                 the test suite
madhoobing-harness-ui/  the optional Harness app (desktop and web), with its own README
factory-bridge/         an optional service that carries Orbit tickets to a runner
scripts/                personal wiring scripts for this machine
architecture.html       the audit page: flows, determinism map, deviation table
.factory/               this repo runs its own harness: the board and memory.md
.claude/skills/         skills for working in this repo, separate from the harness
project<N>-<suffix>/    a disposable experiment                         (gitignored)
```

## The loop this repo runs

```
create a project  ->  run an agent in it  ->  read the transcript  ->  fix the harness
```

Open Claude Code, Codex or OpenCode inside a created project and give it real work. When something
goes wrong, the transcript is the evidence: Claude Code keeps it under `~/.claude/projects/`, Codex
under `~/.codex/sessions/`, and OpenCode in its server. It shows every hook firing, every subagent
spawned, and every turn the agent took. Fix the harness against what actually happened, then create
a fresh project - `AGENTS.md` and the hooks load once at session start, so a running session never
sees a change.

## Where decisions live

`.factory/memory.md` holds the choices that stay true after the task that produced them: why the
CLI only warns in most places and where it refuses, why a Stop hook says a thing once, why the board lives in git. Its Index at the
top is one line per decision still true; `./factory memory show <id>` opens one. Read the Index
before changing behaviour that looks arbitrary - it usually is not.

This repository runs the harness on itself, so its own work sits on a board in `.factory/tickets/`.
Run `./factory next` here like in any other project.
