# Madhoobing Harness

A lab for building the environment we give AI coding agents.

The **kit** is the environment: context files, skills, MCP servers, CLI tools.
We spawn disposable projects, hand them a kit profile, run an agent
(Claude Code, Codex), watch what happens, and promote whatever works back
into the kit.

## Layout

```
kit/                  the environment we hand to agents  (tracked)
  context/            CLAUDE.md, AGENTS.md
  skills/             skills copied into spawned projects
  mcp/                MCP server configs
  tools/              scripts and CLIs
profiles/             named bundles — which kit pieces a project gets
bin/                  spawn and promote
experiments/          findings, one file per spawned project  (tracked)
project1-foo/         a spawned project                     (gitignored)
.claude/skills/       skills for working *in this repo* — not part of the kit
```

## Loop

```
spawn  ->  run an agent  ->  record findings  ->  promote what worked
```

1. `node bin/spawn.mjs <suffix> --profile <name>` creates `project<N>-<suffix>/`,
   copies the profile's kit pieces in, and writes a manifest of exactly what
   the agent received (path + hash).
2. Run Claude Code or Codex inside that project. Give it a real task.
3. Write down what worked in `experiments/project<N>-<suffix>.md` (spawn
   prefills it with the profile and manifest).
4. Promote the assets that earned their place back into `kit/`.

Spawned projects are gitignored and disposable. The manifest plus the
experiment file are the durable record — delete the project freely.

## Why copy instead of symlink

Each experiment is a frozen snapshot. Editing the kit later never rewrites
what a past run actually saw, so comparisons across runs stay honest.

## Status

Step 1 of 8 — repo skeleton. See the build steps in the working notes.
