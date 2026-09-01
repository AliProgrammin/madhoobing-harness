# Madhoobing Harness

A file-based work loop for AI coding agents. The agent takes tickets off a folder-based board,
builds, verifies blind, and commits - and every fact it needs to keep going lives on disk, so a
lost context or a killed terminal costs nothing.

![Architecture](architecture.svg)

The full audit version - the turn lifecycle, what is deterministic versus model judgment, and
where the agent can deviate - is [`architecture.html`](architecture.html). Open it in a browser.

## Install

You need Node 18 or newer, and git access to this repository. Nothing installs globally - the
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

## Layout

```
madhoob-harness/      the harness itself
  bin/factory.mjs     the CLI, copied into every project it creates
  templates/basic/    AGENTS.md, .claude/skills/, the hooks, .gitignore
  test/               the test suite
architecture.html     the audit page: flows, determinism map, deviation table
.factory/             this repo runs its own harness: the board and memory.md
.claude/skills/       skills for working in this repo, separate from the harness
project<N>-<suffix>/  a disposable experiment                       (gitignored)
```

## The loop this repo runs

```
create a project  ->  run an agent in it  ->  read the transcript  ->  fix the harness
```

Open Claude Code inside a created project and give it real work. When something goes wrong, the
transcript under `~/.claude/projects/` is the evidence: it shows every hook firing, every subagent
spawned, and every turn the agent took. Fix the harness against what actually happened, then create
a fresh project - `AGENTS.md` and the hooks load once at session start, so a running session never
sees a change.

## Where decisions live

`.factory/memory.md` holds the choices that stay true after the task that produced them: why the
CLI never gates, why a Stop hook says a thing once, why the board lives in git. Read it before
changing behaviour that looks arbitrary - it usually is not.

This repository runs the harness on itself, so its own work sits on a board in `.factory/tickets/`.
Run `./factory next` here like in any other project.
