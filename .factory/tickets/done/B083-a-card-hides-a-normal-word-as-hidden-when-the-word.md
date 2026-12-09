---
id: B083
title: A card hides a normal word as [hidden] when the word matches a value in the credentials file
milestone: M26
blocked-by: []
waiting-on:
owner: agent
waiting-since:
needs:
options:
recommend:
asked-by:
tried:
context:
answer: Narrow it - only values on key: value lines count, never words from prose
answered: 2026-12-09T08:12:34.790Z
session: 77e2b5e0-ad42-4abb-9448-6cac6254cb72
---

## Goal

A card, a ticket and a report hide each value of credentials.md, and never a word from its prose.

## Done when

- [ ] A word from a prose line, a long table cell or a code span with a space in credentials.md stays visible on a ticket note.
- [ ] Each value shape of the B072 test stays hidden: KEY=value, "Label: value", "Label: user / password", a short table cell, an inline code span and a fenced line.
- [ ] A key after a colon inside a sentence stays hidden when it has letters and digits, or 16 characters or more.
- [ ] On the real credentials files of 11 projects, no value that looks like a key leaves the hidden set (count by masked shape, no value printed).

## Steps

- [ ] Reproduce it as a user, end to end
- [ ] Find the cause
- [ ] Make the smallest fix
- [ ] Add a test that failed before the fix
- [ ] Use it as a user again
- [ ] Revert what a wrong guess added

## Answers

- 2026-12-09 Do I narrow the rule that hides credential words on question cards? - Answer: Narrow it - only values on key: value lines count, never words from prose

## Evidence

- 2026-12-09 .factory/artifacts/verify-B083-diag.json
- 2026-12-09 .factory/artifacts/verify-B083.json

## Checks

- 2026-12-09 green: nice npm test (1085 pass, 0 fail, heavy queue), cd madhoob-harness && nice npm run test:guards, node madhoob-harness/scripts/release.mjs --check
