---
name: harness-cli
description: Use the factory CLI to read this project's work items, write tickets, and pick up the next one. Use at the start of a session, after finishing an item, when writing a ticket, or when unsure what to work on next.
menu: how to drive the CLI, the ticket format, and the work loop
order: 4
harness: true
---

# The factory CLI

`factory` holds this project's work: tickets, milestones, and what comes next. It does not run your
checks, and it does not gate you. It answers one question well: what should I be doing right now.

## Learn the surface first

Run `./factory help`, then `./factory help <command>` for any command you are about to use. Do this once
per session, before your first call. The CLI is the single source of truth for its own flags, so
this skill does not restate them.

**Done when:** you can name the commands you are going to use in this session.

## The loop

```
./factory next --json                      ->  the next unblocked item, or nothing
./factory ticket move <id> in-progress
   build it
./factory ticket move <id> in-review
   test it, per AGENTS.md "Test your work"
./factory ticket move <id> done            ->  may report milestoneComplete
./factory next --json                      ->  again
```

When `ticket move ... done` reports `milestoneComplete`, that was the last open ticket in the
milestone: a natural place to stop and verify, though not the only one. Whether you verify here, or
did it earlier at a ticket that carried more risk, is your call. Then keep going - a milestone
boundary is somewhere to check the work, not somewhere to hand back the turn.

Keep going while `next` returns an item.

A returned item is not a moment to check in: take it. Every result carries a `hint` with the exact
command to run next, so there is never a guess about the next move. The reason `next` exists is so
the work continues without a human in the loop for every step.

**Done when:** `next` returns `stop`, or you have hit one of the gates below.

## Where you genuinely stop and ask

- Destructive or irreversible actions.
- Anything external-facing, or that sends project content to a third party.
- Anything security-sensitive, including credentials.
- A decision about what the product should be, rather than how to build it.

Ask, get an answer, then carry on with the loop.

## Statuses

```
todo  ->  in-progress  ->  in-review  ->  done
```

- `todo` - agreed but not started, including what is still being discussed
- `in-progress` - being built right now
- `in-review` - built, and you are verifying it: checks green, browser QA where it is user facing
- `done` - verified

You move a ticket the whole way, `done` included. Nobody moves it for you, and nothing sits waiting
for a human to bless it.

Move a ticket when its real state changes, not when you start thinking about it. The folder is the
status, so a ticket file carries no `status:` field and there is nothing to keep in sync.

## Writing a ticket

Keep a ticket short enough to read in full and specific enough to act on. Every ticket answers two
things: what has to become true, and how you will know it did.

Before you write or edit a ticket or a milestone, read [`FORMATS.md`](FORMATS.md) in this folder for
the file anatomy, the id scheme, and the milestone format.

**Done when:** someone who was not in the conversation could pick the ticket up.

## What `next` returns

The CLI reports the state of the board and hands back an instruction. It never reads your source,
never guesses what your project is, and has no opinion baked into it: the judging is yours.

`next` is read-only. It scans the ticket folders, skips anything whose `blocked-by` is not all in
`done/`, and returns the first item that is left. Order:

1. Unfinished work first: `in-progress`, then `in-review`. A ticket you already started gets
   finished before you begin a new one.
2. Then milestone order.
3. Then id.

```json
{
  "action": "implement",
  "item": "F003",
  "title": "Password reset flow",
  "path": ".factory/tickets/todo/F003-password-reset-flow.md",
  "milestone": "M1",
  "status": "todo",
  "reason": "F001 and F002 are in done/; F003 is the next unblocked item in M1."
}
```

`action` is one of three:

- **`implement`** - work to do. Take it.
- **`plan`** - there is no open work. This is not a reason to stop. Read the `hint`: on an empty
  board it tells you to check whether this project already records work or decisions somewhere
  other than `.factory/tickets/`, because an empty board in an existing project usually means the backlog is
  still sitting elsewhere. If it is, bring it in with the `adopt` skill before planning anything
  new. If it is not, agree the work with the user and write the tickets.
- **`stop`** - open work exists but every path is blocked. Say which blocker, and why it is stuck.

`plan` and `stop` carry `item: null` and the same `reason` and `hint` fields.

Read `reason` and sanity-check it against the folders rather than obeying it blindly.
