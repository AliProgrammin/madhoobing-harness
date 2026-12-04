---
id: B085
title: The Review tab of the app shows the question page as raw text, and it can be old
milestone: M27
blocked-by: []
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

The user answers questions only on the real question page, with its cards.

## Done when
- [ ] The question page in the Review tab opens the real page in Interrogator, as the chip does. The tab never draws `:::question` as raw text.
- [ ] The page that the user sees is written fresh at that moment.

## Steps

- [ ] Reproduce it as a user, end to end
- [ ] Find the cause
- [ ] Make the smallest fix
- [ ] Add a test that failed before the fix
- [ ] Use it as a user again
- [ ] Revert what a wrong guess added

## Commits

- d6cc2dd B085: the Review tab opens the real question page and never draws :::question as text
