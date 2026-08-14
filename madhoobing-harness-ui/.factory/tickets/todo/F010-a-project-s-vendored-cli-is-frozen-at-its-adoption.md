---
id: F010
title: A project's vendored CLI is frozen at its adoption date
type: feature
---

# A project's vendored CLI is frozen at its adoption date

Every project copies the CLI into `.factory/cli.mjs` when it is created or adopted, and
nothing refreshes it. Agentic-lab still runs the copy from 10 Aug:

```
$ ./factory skills list
error: no command 'skills'
```

Its daily commands are fine - `next`, `ticket`, `milestone` have not changed - so the drift
is silent until an agent reaches for something newer and is told the command does not exist.
It is also why the app shells the embedded harness for `uninstall` and `skills` rather than
the project's own copy.

## The shape

`factory update [<dir>]`: rewrite `.factory/cli.mjs` from the harness and set
`.factory/version`. Nothing else in the project is touched - the agreement, the board and the
skills are separate concerns with their own commands.

Refreshing on open was the alternative and is rejected: the app would be writing into
`.factory`, and only the CLI writes there.

The app surfaces it rather than doing it quietly. `version` already says how old a project
is, so a lane whose CLI is behind can offer **Update** the way the drawer offers Remove,
and `factory update` is what the button shells.

## Done when

- `factory update` in a project replaces its CLI with the harness's and bumps `version`
- Running it on Agentic-lab makes `./factory skills list` work in that project
- It refuses outside a project, and says so
- A project already current reports that it is, and rewrites nothing
- The app shows which projects are behind and updates one from the lane
- A test adopts a project with an old CLI stub, updates it, and asserts the new command runs
