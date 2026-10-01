# madhoob-harness

The environment given to an AI coding agent: a working agreement, skills, a stop hook, and a
CLI that holds the work. It needs nothing but node and a terminal.

There is a desktop app for watching and driving projects built with it -
[madhoobing-harness-ui](https://github.com/AliProgrammin/madhoobing-harness-ui) - and the
dependency runs one way. The app reads this harness and shells this CLI; removing the app
leaves every project working exactly as before.

`factory` holds a project's work items and tells an agent what to do next.

It does not run your checks, and it does not gate anything. The project owns truth through its own
test, lint, and build commands; `AGENTS.md` and `.claude/skills/` own behaviour; this CLI owns work
state and nothing else.

## Nothing is installed globally

The CLI travels with the project. `create` copies `bin/factory.mjs` into the new project and writes
a `./factory` shim next to it, so every project is self-contained and needs only node 18+.

```
node madhoob-harness/bin/factory.mjs create my-app   # once, to make the project
cd my-app
./factory next                                   # from then on, always project-local
```

There are no runtime dependencies and nothing to add to your PATH.

## Commands

```
./factory create <directory>       # a new project
./factory init [directory]         # add the harness to an existing repository

./factory next [--json]

./factory ticket new "<title>" [--type feature|bug|chore] [--milestone <id>] [--blocked-by <ids>]
./factory ticket move <id> <todo|in-progress|in-review|done>
./factory ticket wait <id> "<what you need from the user> - default: <what you do>" | --clear
./factory ticket block <id> <blocker-ids...> | --clear
./factory ticket list [--status <s>] [--milestone <id>]
./factory ticket show <id>

./factory skills list
./factory skills drift [<skill>]   # what this project still teaches that no skill sanctions
./factory skills enable|disable <skill>

./factory milestone new "<title>"
./factory milestone list

./factory help [command]
```

Every command takes `--json`. `--project <path>` points at a project other than the current
directory; otherwise the project root is found by walking up to the nearest `tickets/todo`.

## Output contract

- `--json` writes valid JSON only to stdout.
- Human errors go to stderr, never stdout.
- Every failure carries `error.code` and, where there is an obvious one, a `next` action.
- The only files ever written are under `tickets/` and `milestones/`, plus whatever `create` writes
  into a new directory.
- `next`, `ticket list`, `ticket show`, and `milestone list` write nothing at all.

Exit codes:

| code | meaning |
| ---- | ------- |
| 0 | ok |
| 2 | invalid request |
| 3 | not a factory project |

There is no "check failed" code, because the CLI never runs a check.

## What `create` writes

```
my-app/
  factory                 shim -> bin/factory.mjs
  bin/factory.mjs         the CLI itself, copied in
  AGENTS.md               working agreement, incl. how to test the work
  memory.md               durable product decisions
  README.md
  package.json
  .gitignore
  .claude/skills/
    harness-cli/          the loop, ticket and milestone formats
    browser-qa/           headless playwright-cli
  tickets/
    todo/  in-progress/  in-review/  done/
  milestones/
  test/smoke.test.mjs
```

The CLI is copied into the project on purpose: no global install, no PATH, no version skew between machines. The cost is that updating the harness does not update projects already created.

## Tickets

Status is the folder. A ticket file carries no `status:` field, so nothing can fall out of sync, and
`git log` gives you the board's history for free.

```
tickets/todo/F003-password-reset-flow.md
```

Ids are a letter plus three digits: `F` feature, `B` bug, `C` chore. Allocated as the highest
existing number for that letter plus one, counted across all four folders. Everything resolves by id
alone, so renaming a slug is always safe.

```markdown
---
id: F003
title: Password reset flow
milestone: M1
blocked-by: [F001, F002]
---

## Goal

A user who forgot their password can get back in without contacting support.

## Done when

- [ ] Request form sends a single-use link that expires after 30 minutes
- [ ] Following the link sets a new password and ends all existing sessions

## Notes
```

`blocked-by` is the only field `next` reads besides `id`. A blocker clears once it reaches `done/`.\nBoth `--blocked-by` and `--milestone` are validated on `ticket new`, and the error names the command\nthat fixes it.

## `next`

Read-only, derived from the folders on every call. There is no plan file, so there is nothing to go
stale.

Order: unfinished work first (`in-progress`, then `in-review`), then id.

A milestone groups related tickets, like an epic. It is deliberately **not** a priority: ordering by
it would park every ad-hoc ticket behind an entire epic. Tickets are the unit of work and never need
a milestone.

`action` is one of `implement` (work to do), `plan` (no open work, write tickets) or `stop` (open
work exists but everything is blocked). Every result carries a `hint` with the exact next command,
so an agent is never left guessing.

```json
{
  "action": "implement",
  "item": "F003",
  "title": "Password reset flow",
  "path": "tickets/todo/F003-password-reset-flow.md",
  "milestone": "M1",
  "status": "todo",
  "reason": "F001 and F002 are in done/; F003 is the next unblocked item in M1."
}
```

```json
{
  "action": "plan",
  "item": null,
  "reason": "No tickets yet. Agree the work with the user, then write it down.",
  "hint": "./factory ticket new \"<title>\" [--milestone <id>]"
}
```

## The loop

```
./factory next --json
./factory ticket move <id> in-progress
   build it
./factory ticket move <id> in-review
   run the project's checks, per AGENTS.md "Test your work"
./factory ticket move <id> done
./factory next --json
```

The agent moves a ticket the whole way, `done` included. Nothing waits for a human to move it.

## The stop hook

`.claude/hooks/keep-going.mjs` runs when the agent's turn would end. It asks `./factory next` and,
if the board still has unblocked work, blocks the stop and hands the item back. It decides nothing
itself: it relays what `next` said.

Guards, because a Stop hook that always blocks would trap the session:

- **25 continuations per session**, then it releases and stays released until the board drains.
- **Never holds a subagent open**, or verification would deadlock.
- **Silent outside a factory project**, and on any error.
- **A stop inside its own continuation passes only if the board moved.** Without that clause the
  agent got a free second stop: end the turn, get pushed, do a little, end again unchallenged.

The one thing an agent legitimately stops for is something only a person can give - a credential,
an account, a product decision. `blocked-by` cannot say that, because it only names other tickets,
so the agent used to say it in prose and the hook fought it. `./factory ticket wait <id> "<what>"`
records it where both `next` and the hook read it: `next` skips the ticket, the stop is legitimate,
and any `ticket move` clears the flag so it cannot rot.

Remove the hook by deleting `.claude/settings.json`. The rest of the harness works without it; the
hook only makes the AGENTS.md rule mechanical instead of advisory.

## Work modes

`.factory/config` selects the work mode. Missing config means `mode: local`.

- `mode: local` is for direct work with the user. It also applies to the browser-hosted Harness on a remote machine.
- `mode: cloud` is for unattended work, such as the optional Orbit factory.

Both modes use the same harness folder structure and CLI. Direct work and unattended work must
use separate checkouts, boards, and agent sessions. The web UI does not need the Orbit bridge.
The repository must track harness files for a clone to include them. `factory init` adds
missing harness files. `factory update` refreshes an existing installation and preserves project edits.

In unattended mode, `ticket wait`, `report`, and moves to `in-review` or `done` append JSON lines
to `.factory/state/outbox.jsonl`. The bridge reads that file. Two Claude Code PreToolUse hooks
in `.factory/hooks/` also apply:

- `cloud-question.mjs` denies `AskUserQuestion` and sends the question to the outbox.
- `cloud-guard.mjs` refuses force pushes, destructive database commands, recursive forced deletion
  outside the project, `terraform destroy`, and `sst remove`. It also refuses commands that name a `prod` or `production` stage.

A normal push to `main` or `master` is not on this hook's refusal list. In local mode both hooks
exit without a decision. Agent permissions and service access still apply in both modes.
A user request or ticket must authorize the deployment target. The mode does not grant deployment access.

## Retiring a skill

A skill's `keywords:` frontmatter names the words that betray its tool. Deleting the folder
deletes that record, and a project still naming the tool goes quiet at the moment it most needs
telling. So a skill that leaves the harness is added to `RETIRED` in the CLI - a name, a date, why
it went, its keywords, and what replaces it.

`./factory skills drift` reads that list plus any shipped skill this project does not have, scans
the board, memory, README, docs and tracked source, and hands over a goal-based prompt with a
"Done when". `update` reports the same thing, because a retired tool still taught is the one kind
of stale a copied folder cannot fix.

## How the agent speaks

`.claude/output-styles/simple-english.md` and `"outputStyle": "simple-english"` in
`.claude/settings.json` put ASD-STE100 Simplified Technical English into the system prompt of every
session in the project, and nowhere else. The `simple-english` skill carries the full rules, a
substitution table, and `lint.mjs`, which counts the violations a regex can see.

A project that names a different `outputStyle` keeps its own choice - that is how this is turned
off. Rules and reference tables are adapted from
[AminBlg/SimpleEnglish](https://github.com/AminBlg/SimpleEnglish) (MIT). The standard itself is a
free download at [asd-ste100.org](https://asd-ste100.org).

## Tests

```
npm test
```

## Note on `templates/basic/gitignore`

It ships without the leading dot, and `create` restores it. npm renames a packaged `.gitignore` to
`.npmignore` on publish, which would silently break `create` for anyone installing from the
registry.
