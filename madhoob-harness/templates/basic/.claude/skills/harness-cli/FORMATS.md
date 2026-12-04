# Ticket and milestone file formats

Read this before writing or editing a ticket or a milestone. The loop itself does not need it.

## Ticket files

```
.factory/tickets/todo/F003-password-reset-flow.md
```

- **Id** is a letter plus three digits: `F` feature, `B` bug, `C` chore. Pick the letter with
  `./factory ticket new "<title>" --type feature|bug|chore`, which defaults to `feature`.
  The number is the highest existing one for that letter plus one, counted across all six folders,
  so ids are never reused. The same id in two folders - or twice in one folder - makes the board
  ambiguous, and the CLI refuses to work from it. Its error names a free id: write it into the
  `id:` line and the file name of one copy.
- **Filename** is `<id>-<slug>.md`. Everything resolves by id alone, so the slug is decoration and
  retitling a ticket is always safe.
- **No `status:` field.** The folder is the status.
- **`blocked-by`** names the tickets this one waits on. A blocker is satisfied once it reaches
  `done/`.
- **`waiting-on`** records what a ticket needs from a person, in one line, with the default the
  agent takes without an answer. `next` skips it, and any `ticket move` clears it: the move is the
  proof the wait ended, and it prints the question it cleared.
- **`owner`** is `agent` unless a person holds the work. `next` returns only agent-owned tickets,
  and `next --as <who>` is how the holder gets theirs back.
- **`serves`** names the lines of `.factory/brief.md` that the ticket serves: `serves: [R1, R3]`,
  or `serves: outside`. It is there only in a project with a brief. Set it with
  `./factory ticket new "<title>" --serves R1,R3`. A line that is not in the brief is refused.
- **`touches`** names the folders and files that the ticket changes, from the project root:
  `touches: [src/api/, docs/setup.md]`. Set it with `--touches` on `ticket new`, or with
  `./factory ticket touches <id> <path,path>`. A path out of the project root is refused. Two
  tickets overlap when a path of one is equal to, or inside, a path of the other.
- **`made`** is the harness version that wrote the ticket. Such a ticket does not move to
  `in-review` or `done` with guide text, with an empty "How to try it", or with a lost proof file.
  An older ticket with no `made:` gets a warning only.
- **`proof`** is the picture that the user wants: `screenshot` or `video`. Set it with
  `./factory ticket proof <id> screenshot|video|none`. The move to `done` needs that file in
  `## Evidence`, or a line "No screen: <why>" in the ticket.
- **`later`** and **`later-why`** mark work that is not for now: `./factory ticket later <id>
  "<why>"`. `next` does not give it. `./factory ticket now <id>` removes both lines.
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
proof: screenshot
made: 90
---

## Goal

A user who forgot their password can get back in without contacting support.

## For whom and why

A shop owner who forgot the password. Today the owner writes to support and waits a day.

## How to try it

http://localhost:3000/sign-in

1. Click "Forgot password" and enter the email of the seeded user.
2. Open the link in the local mail catcher, and set a new password.
3. Sign in with the new password: the dashboard opens.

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

## Steps

`ticket new` writes the short steps of the ticket's kind under `## Steps`, after the "Done when"
list. Tick each step when it is done. A step that does not apply stays, with its reason:
`- [x] Check it as a user - skip: <reason>`. The steps are a guide: a ticket with no `## Steps`
section works as before, and no command reads the ticks.

- Bug: reproduce it as a user, find the cause, make the smallest fix, add a test that failed
  before the fix, use it as a user again, revert what a wrong guess added.
- Feature: build the smallest slice that runs, build the rest, check it as a user, add its entry
  to the feature map in `.factory/verify.md`, remove what the change orphaned.
- Chore: say what must not change, do it, run the checks that cover it.

Three sections are the CLI's to write, and a ticket picks them up as work happens:

- `## Checks` - `./factory ticket checks <id> "<command>"...` adds a dated green line.
- `## Commits` - every move rewrites it from the commits whose message names the id.
- `## Evidence` - the files that prove the ticket: verify reports, screenshots, videos, logs.
  One line per file, `- <YYYY-MM-DD> <path> - <what it shows>`, with ` (local only)` appended
  when git ignores the path, so a reader knows the file lives on this machine alone.
  `./factory ticket evidence <id> <path> "<what it shows>"` adds a line; it refuses a path that
  does not exist and never lists a path twice. A move to `in-review` or `done` links, by itself,
  every file under `.factory/artifacts/` whose name carries the id as a whole word
  (`verify-F003.md`, `F003-reset-form.png`), so name evidence with the id and it attaches itself.

```markdown
## Evidence

- 2026-09-03 .factory/artifacts/verify-F003.md - blind verification, round 1
- 2026-09-03 .factory/artifacts/F003-reset-form.png (local only)
```

**Done when:** someone who was not in the conversation could pick the ticket up.

## Milestone files

```markdown
---
id: M1
title: First release
---

Runs end to end: npm start

## Goal

One sentence on what shipping this milestone gets us.

## Ships when

- [ ] F001, F002, F003 in done/
```

A ticket points at a milestone by id. Milestones carry no dates and no estimates.

`Runs end to end:` holds the command or the url of the first path a user can run. The scaffold
has it empty. While it is empty and the milestone has no done ticket, `next` asks for the
smallest end-to-end slice first. A milestone file with no such line brings no hint.

A milestone carries a `## Evidence` section the same way a ticket does, for the proof taken at its
boundary - the verify report, the screenshots. `./factory milestone evidence <id> <path> "<what it
shows>"` adds a line, with the same rules.

`next` does not order by milestone: a milestone groups tickets, it is not a priority. Status rank
decides - `in-progress`, then `in-review`, then `todo` - and id breaks the ties.
