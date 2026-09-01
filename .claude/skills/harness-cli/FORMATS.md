# Ticket and milestone file formats

Read this before writing or editing a ticket or a milestone. The loop itself does not need it.

## Ticket files

```
.factory/tickets/todo/F003-password-reset-flow.md
```

- **Id** is a letter plus three digits: `F` feature, `B` bug, `C` chore. Pick the letter with
  `./factory ticket new "<title>" --type feature|bug|chore`, which defaults to `feature`.
  The number is the highest existing one for that letter plus one, counted across all four folders,
  so ids are never reused. The same id in two folders - or twice in one folder - makes the board
  ambiguous, and the CLI refuses to work from it. `./factory ticket renumber <path>` gives the
  named file a fresh id and repairs it.
- **Filename** is `<id>-<slug>.md`. Everything resolves by id alone, so the slug is decoration and
  retitling a ticket is always safe.
- **No `status:` field.** The folder is the status.
- **`blocked-by`** names the tickets this one waits on. A blocker is satisfied once it reaches
  `done/`.
- **`waiting-on`** records what a ticket needs from a person, in one line. `next` skips it, and any
  `ticket move` clears it: the move is the proof the wait ended.
- **`owner`** is `agent` unless a person holds the work. `next` returns only agent-owned tickets,
  and `next --as <who>` is how the holder gets theirs back.
- **`milestone`** must already exist. `./factory milestone new "<title>"` creates one; an unknown id
  is refused. A milestone can name the tickets it truly needs in its own `requires:` list.

```markdown
---
id: F003
title: Password reset flow
milestone: M1
blocked-by: [F001, F002]
waiting-on:
owner: agent
---

## Goal

A user who forgot their password can get back in without contacting support.

## Done when

- [ ] Request form sends a single-use link that expires after 30 minutes
- [ ] Following the link sets a new password and ends all existing sessions
- [ ] A reused or expired link shows a clear message, never a blank page

## Notes

Reuses the existing mailer. No new dependency.
```

Every "Done when" line is something you can observe being true or false, never "implement the
feature". That list is the requirement set your work gets judged against, so vague lines produce
vague work.

**Done when:** someone who was not in the conversation could pick the ticket up.

## Milestone files

```markdown
---
id: M1
title: First release
---

## Goal

One sentence on what shipping this milestone gets us.

## Ships when

- [ ] F001, F002, F003 in done/
```

A ticket points at a milestone by id. Milestones carry no dates and no estimates.

`next` does not order by milestone: a milestone groups tickets, it is not a priority. Status rank
decides - `in-progress`, then `in-review`, then `todo` - and id breaks the ties.
