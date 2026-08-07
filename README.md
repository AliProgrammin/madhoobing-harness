# Madhoobing Harness

A lab for building the environment we give AI coding agents: context files, skills, a work-tracking
CLI, and hooks.

The harness itself lives in [`madhoob-harness/`](madhoob-harness) and is published on its own at
`AliProgrammin/madhoob-harness`. This repository is where it gets tried out.

## Layout

```
madhoob-harness/      the harness, published separately
  bin/factory.mjs     the CLI, copied into every project it creates
  templates/basic/    AGENTS.md, .claude/skills/, the stop hook, .gitignore
  test/               67 tests
memory.md             durable decisions about how the harness behaves
.claude/skills/       skills for working in this repo, separate from the harness
project<N>-<suffix>/  a disposable experiment                       (gitignored)
```

## Loop

```
create a project  ->  run an agent in it  ->  read the transcript  ->  fix the harness
```

```
node madhoob-harness/bin/factory.mjs create project9-lxin-lklrg
```

Open Claude Code inside it and give it real work. When something goes wrong, the transcript under
`~/.claude/projects/` is the evidence: it shows every hook firing, every subagent spawned, and every
turn the agent took. Fix the harness against what actually happened, then create a fresh project -
`AGENTS.md` and the hooks load once at session start, so a running session never sees a change.

Experiment projects are gitignored and disposable.

## Where decisions live

`memory.md` holds the choices that stay true after the task that produced them: why the CLI never
gates, why a Stop hook says a thing once, why design and discussion are separate surfaces. Read it
before changing behaviour that looks arbitrary - it usually is not.
