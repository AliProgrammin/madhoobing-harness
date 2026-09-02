---
id: F012
title: a progress report the user can read when a ticket finishes
milestone: M3
blocked-by: [F011]
waiting-on:
owner: agent
---

## Goal

When a ticket finishes, the user gets a few plain bullets that say what they asked for and where
it stands, in the chat and in one file they or the app can open later.

## Done when

- [ ] `./factory report` writes `.factory/progress.md`: the date, the goal the user asked for in
      their words, and the bullets. The latest report is on top and earlier ones stay below it.
      The exact input shape is the builder's choice, and `factory help report` describes it.
- [ ] The command prints the report as it was written, so the chat and the file say the same.
- [ ] `ticket move <id> done` names the report in its hint, so the next command an agent sees is
      the one that writes it.
- [ ] The template agreement has a short rule: after each finished ticket, report in a few plain
      bullets, less technical than the ticket, and write it with `factory report`. A report says
      what the user asked for, what works now, and what comes next.
- [ ] The `harness-cli` skill documents the command and the file.
- [ ] `.factory/progress.md` is tracked by git like the rest of the board's text: the ignore
      rules do not hide it, and the board commit hook commits it.
- [ ] A test covers the file's shape after two reports and the hint after a move to done.
- [ ] `npm test` green.

## Notes

The user's words on 2026-09-02: "every now and then the orchestrator should report to me in a very
concise way: you requested this feature, here is the progress on it, in bullet points, less
technical than the tickets, more high level". They chose: when a ticket finishes, in the chat and
in a file. Decision is in `.factory/memory.md`.

Blocked by F011 because both change the template agreement, and one agreement hash change at a
time keeps `PRIOR_AGREEMENT_HASHES` easy to follow.

The app (`madhoobing-harness-ui`) is not in this ticket. Once the file exists with a fixed shape,
a view for it is a separate ticket for the user to ask for.

## Commits

- 566e26d board: M3 with F011 and F012
- f43a618 board: F011 to done, F012 in progress
- 57fccac F012: a progress report the user can read when a ticket finishes

## Checks

- 2026-09-02 green: npm test (242 pass); ./factory report on this repository printed the bullets and wrote .factory/progress.md, which git does not ignore; update . refreshed the agreement, harness-cli and board-commit
