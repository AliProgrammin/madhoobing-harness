---
id: B009
title: the bridge speaks Orbit's named statuses and never repeats a failed delivery
milestone: M4
blocked-by: []
waiting-on:
owner: agent
---

## Goal

Orbit now names its statuses per project ("Backlog", "In Review", "Done") and reports the category
apart, as `statusCategory`. The bridge still compares and sends the old codes (`IN_REVIEW`, `DONE`).
Every status update to Orbit fails with a 422, and the bridge retries the same outbox line every
minute with the comment already posted. Measured on 2026-09-05: 1182 duplicate "In review" comments
on TODO-4 and 1169 duplicate silence reports on TODO-2, over one day.

## Done when

- [ ] Pickup skips an issue whose `statusCategory` is DONE or whose status name contains "review",
      whatever the project calls its statuses. The old code spellings still work.
- [ ] On a harness ticket moving to in-review, the bridge sends the project's own review status name,
      read from `project.get`, and sends the status before the comment.
- [ ] A delivery that Orbit refuses with a 4xx is given up after one admin note, and the line is
      remembered as sent. A 5xx or a network error still retries.
- [ ] The silence report resets only on a new outbox line, never on a re-read of an old one.
- [ ] The fake Orbit in the tests speaks the new shape: named statuses with a category, and a 422
      on an unknown status name.
- [ ] Tests cover each line above. `npm test` green.
- [ ] The duplicate comments on TODO-2 and TODO-4 are deleted from Orbit, and the fixed bridge runs
      on the runner again.

## Notes

## Checks

- 2026-09-05 green: npm test, node --test factory-bridge/test/*.test.mjs

## Commits

- 91bb572 B009: the bridge speaks Orbit's named statuses and gives up a refused delivery once
- a57c143 B009: a failed give-up note is logged, never retried
