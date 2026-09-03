---
name: harness-cli
description: Use the factory CLI to read this project's work items, write tickets, and pick up the next one. Use at the start of a session, after finishing an item, when writing a ticket, or when unsure what to work on next.
menu: how to drive the CLI, the ticket format, and the work loop
order: 3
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
   test it, per AGENTS.md "Test your work"
   commit it - the commit lands only after the checks ran green
./factory ticket move <id> in-review
   check it: its own checks green, and a review at normal risk
   (blind verification waits for the milestone end or the push - the `verify` skill)
./factory ticket evidence <id> <path> "<what it shows>"   ->  a file that proves it
./factory ticket move <id> done            ->  may report milestoneComplete
./factory report --ticket <id> "<asked>" "<bullet>"...   ->  the user's plain progress report
./factory next --json                      ->  again
```

When `ticket move ... done` reports `milestoneComplete`, that was the last open ticket in the
milestone: a natural place to stop and verify, though not the only one. Whether you verify here, or
did it earlier at a ticket that carried more risk, is your call. Then keep going - a milestone
boundary is somewhere to check the work, not somewhere to hand back the turn.

A ticket names the files that prove it under `## Evidence` - a verify report, a screenshot, a log -
so a person can open the proof. Name an evidence file with the ticket id, under
`.factory/artifacts/` (`verify-F003.md`, `F003-reset-form.png`), and the move to `in-review` or
`done` links it by itself. `./factory ticket evidence` is for a file named some other way, or for
a note on what it shows. `FORMATS.md` has the line format.

Keep going while `next` returns an item. A finished ticket is not an ending: the report that
closes it is written in passing, and `./factory next` runs in the same turn. The only reply
that hands the session back is `stop` - or, before the grilling handoff, a review gate when this
project has that skill on. After the handoff a gate is recorded with `./factory ticket wait`.

## The progress report

The user reads `.factory/progress.md`, not the tickets. When a ticket lands in `done`, run
`./factory report --ticket <id> "<what they asked for, in their words>" "<bullet>" "<bullet>"`.
Bullets say what works now, what comes next, and what needs them, in plain words. The command
keeps the report at the top of the file, newest first, and the Stop hook commits it with the rest
of the board. Then put the same bullets in your reply to the user, word for word. The command's
output is a tool result, and the user does not see tool results.

## Milestones

A milestone is created with its Goal and its "Ships when" list written in the same breath: run
`./factory milestone new "<title>"`, then fill in the file it names, before writing any ticket for
it. A title alone is not a milestone, and `./factory milestone list` marks one whose Goal was never
written as `undefined`.

`./factory milestone show <id>` is how a fresh session orients: it prints the milestone and its
tickets grouped by status, so you can see what it is and where it stands in one command.

A returned item is not a moment to check in: take it. Every result carries a `hint` with the exact
command to run next, so there is never a guess about the next move. The reason `next` exists is so
the work continues without a human in the loop for every step.

**Done when:** `next` returns `stop`, or, before the handoff, you have hit a review gate (if this project has them on).

## Where you genuinely stop and ask

The `review-gates` skill holds the four cases that wait for the user: destructive,
external-facing, security-sensitive, or a product decision. It is a per-project switch -
when the project has turned it off, none of those pause the loop, and only `stop` ends it.

Before the grilling handoff: ask, get the answer, then carry on. After it, the user is gone:
record the question with `./factory ticket wait <id> "<what>"` and carry on with the rest of the
goal. A gate that needs the user is recorded the same way.

## Cloud mode

`.factory/config` holds the harness's own switches, one `key: value` a line. `mode: local` is the
default and means a person is at the keyboard. `mode: cloud` means nobody is: the harness runs on
a machine, and what it would have said to the user goes out through `.factory/state/outbox.jsonl`
instead, one JSON object a line, for a bridge to read.

- `./factory ticket wait <id> "<what>" [--to requester|admin]` appends
  `{ kind: "question", to, ticket, text, at }`. Without `--to`, a question about access,
  credentials, permissions, tokens, environments or deploys goes to the admin, the rest to the
  requester.
- `./factory report` appends `{ kind: "report", ticket, asked, bullets, at }`.
- `./factory ticket move <id> in-review` and `done` append `{ kind: "status", ticket, title, from, to, at }`.
- A refused command appends `{ kind: "refused", command, rule, at }`.

Two PreToolUse hooks do the refusing, and both do nothing in local mode. `AskUserQuestion` is
denied, its text is sent to the outbox, and the answer tells you to record it with `ticket wait`
and go on. Bash is denied for `git push --force`, a push to `main` or `master`, `rm -rf` outside
the project, `DROP TABLE`, `DROP DATABASE`, `TRUNCATE`, `terraform destroy`, `sst remove`, and any
command naming a stage called `prod` or `production`. `deploy: staging` in the config names the
one environment you may deploy to unasked.

## Statuses

```
todo  ->  in-progress  ->  in-review  ->  done
```

- `todo` - agreed but not started, including what is still being discussed
- `in-progress` - being built right now
- `in-review` - built, checks green, committed, and under review: a second reading against the
  ticket, browser QA where it is user facing
- `done` - checked, and reported to the user with `./factory report`

Two lanes sit off that flow, and `next` returns neither:

- `blocked` - real work, waiting on something outside this board. Still counts as open.
- `cancelled` - no longer wanted. Write why in the ticket, because the file is the record of the
  decision, which is why it is cancelled and not deleted. It counts as neither open nor done.

A ticket also carries an `owner`, `agent` by default. `./factory ticket own <id> <who>` hands it to
a person, and `next` walks past it from then on. `next --as <who>` is how that person, or the
session that claimed it, gets it back.

You move a ticket the whole way, `done` included. Nobody moves it for you, and nothing sits waiting
for a human to bless it. The one exception is a ticket that needs the user - a review gate before the
handoff, or a `ticket wait` after it: that one parks where it stands until the user answers,
and `next` walks past it.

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

Plain `next` also resumes: it clears a pause set by `./factory pause` and reports `resumed: true`
when it did. `next --peek` is the read-only form - use it to look at the board without resuming.

`next` scans the ticket folders, skips anything whose `blocked-by` is not all in `done/`, and
returns the first item that is left. Order is status rank, then id:

1. `in-progress` first: a ticket you already started gets finished before you begin a new one.
2. Then `in-review`, then `todo`. Built work gets verified and closed before anything new starts.

Milestones do not affect the order. Ids (creation order) break the ties.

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

Every result also carries `open` and `done` counts for the board and a `command` field with the
exact command to run next. `stalled: true` appears when `next` has returned the same item three
times with nothing moving on the board - finish it, or say what blocks it.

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
