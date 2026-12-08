---
name: review-gates
description: The four cases where you stop and ask the user before you act - destructive actions, external-facing steps, security-sensitive work, and product decisions. Use when you are about to do one of those, or when you are unsure whether a step needs the user's say-so.
menu: the four cases that need the user's say-so before you act, and what does not count
order: 12
optional: true
harness: true
---

<!-- agreement
## Review gates
Stop and say so plainly for: destructive or irreversible actions; anything external-facing or that
sends project content to a third party; anything security-sensitive; a decision about what the
product should be rather than how to build it. The `review-gates` skill says what counts and what
does not. After the grilling handoff, record the gate with `./factory ticket wait` instead of
stopping: the user is not there to answer.
-->

# Review gates

Four kinds of step wait for the user. Everything else you take yourself.

## The four gates

**Destructive or irreversible.** Deleting data, dropping a table, force-pushing over history,
overwriting a file you cannot get back. If you cannot undo it in one step, ask first.

**External-facing.** Anything that leaves this machine and carries the project with it: a git
push, a deploy, publishing a package, posting to an API, sending an email. The push is the gate -
committing locally is not.

**Security-sensitive.** Touching auth, permissions, credentials, or anything that changes who can
see or do what.

**A product decision.** What the product should be, rather than how to build it. Removing a
feature, changing what a screen means, picking between two behaviors a user would notice. Build
questions are yours; product questions are the user's.

## What does not count

Do not stop for the step *before* the gate. Measuring is not acting:

- A read-only diff or dry run (`git diff`, `terraform plan`, `sst diff`) is yours to run. The
  deploy needs the say-so; measuring what it would do does not.
- Writing a CI workflow file is a normal commit. Pushing it is the gate.
- Reading production logs is yours. Changing production is the gate.

Stopping one step early wastes the user's turn and yours. Walk up to the gate, then ask. After
the grilling handoff the user is gone: record the gate with `./factory ticket wait <id> "<what>" --needs <reason> --yes "<what occurs on yes>" --context "<what the work is, why it matters>" --recommend "<yes or no> - <why>"`
and carry on with the rest of the goal.

## How to ask

Say plainly which gate you are at and what you need: "The change is committed. Pushing to GitHub
is external-facing, so it is yours to trigger - or tell me to push." One sentence, then stop -
before the handoff. After it, the same sentence goes into `./factory ticket wait` and you go on.

## Turning this on and off

This skill is a per-project switch, and it starts off: a new project has no gates, and the agent
pushes, deploys and decides without stopping. `./factory skills enable review-gates` installs it
and adds its paragraph to the agreement; `disable` removes both and the agent stops asking again.
