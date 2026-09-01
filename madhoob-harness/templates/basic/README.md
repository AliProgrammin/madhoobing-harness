# Project

## Working with agents

Read `AGENTS.md` first. It is the working agreement, and it is short.

Work lives in `.factory/tickets/`, split across four status folders. Ask the CLI what to do next:

```
./factory next
```

Skills for this project are in `.claude/skills/`.
Durable product decisions are in `.factory/memory.md`.

## Git

The board is tracked, and it commits itself at the end of every turn - see
`.factory/hooks/board-commit.mjs`. `.githooks/commit-msg` warns when a commit message names
no ticket. Git only finds that hook when it is told where to look, so once this is a
repository, run it once:

```
git config core.hooksPath .githooks
```

`./factory update` does this for you too.

## Checks

```
npm test
```
