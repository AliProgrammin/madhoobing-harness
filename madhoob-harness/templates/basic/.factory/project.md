# Project rules

The rules of this project. `AGENTS.md` holds the harness rules and imports this file.
`factory update` replaces `AGENTS.md` and never changes this file.

Write here what only this project needs: its commands, its secrets, its own hooks, its deploy
steps.

Content that is not product (transcripts, research, notes) goes here, outside this repo:

## About this project
Two or three sentences: what the project is, who uses it, and what the agents work on now. The question page shows them.

## Where to open it
The address of the result on each environment, one line each. Status and each report show it
first.

- <environment>: <url>

## Checks
Write the command after each label. The slot comes from `./factory slot take`.

- Tests:
- Lint and type check:
- Where each heavy check runs (dev, staging or this machine):
- End-to-end run on a ticket, on the running stack:
- Start the end-to-end stack:
- Stop the end-to-end stack:
- Full end-to-end run, as one heavy command that starts the stack, runs the suite and stops the
  stack: for example
  `./factory verify run --heavy "<start> && <e2e>; rc=$?; <stop>; exit $rc"`
- Slot to ports and names: for example `web = 3000 + slot * 10`, stack `<project>-slot<N>`

## Rules and their checks
When the user corrects the same mistake a second time, the rule gets a check that fails on that
mistake: a test, a lint rule or a script in the checks above. One row for each rule.

| Rule | Check | Date |
|---|---|---|

## Access
Each login the work needs: its state, its expiry and how it renews. Show this list before the
user leaves. Write names only. Values go in `.factory/credentials.md`. A `check:` command that
exits 0 while the login works lets `./factory access check` mark it ok or expired.

- <login>: <state>, expires <when>, renews by <how>, check: `<command>`

## People
Each person or team that the work needs, what they own, and their state: available, not yet or
no. `./factory people set` writes a line. A wait on a person who is "not yet" parks with no card.

- <name>: <what they own> - <state>, <date>

## Permissions
What an agent can do on each environment with no question. The start: read-only steps are free,
each change is a question.

- <environment>: read-only steps are free, each change is a question

## Known red checks
Each check that was red before the current work: the check, why it fails, and since when.
When a check goes green, remove its line.
