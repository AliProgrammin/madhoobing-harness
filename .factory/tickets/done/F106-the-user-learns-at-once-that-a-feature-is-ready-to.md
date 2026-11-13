---
id: F106
title: The user learns at once that a feature is ready to try, and where
milestone: M22
blocked-by: []
waiting-on:
owner: agent
touches: [madhoob-harness/bin, madhoob-harness/templates, madhoob-harness/test]
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

When a feature goes live, the agent tells the user at once what is ready, where it is and how to try it. The user does not ask.

## Done when

- [ ] A move to done makes each feature map entry ready whose named tickets are all done, and the output tells the agent to say it now, proved by a test
- [ ] `.factory/state/ready.json` keeps each ready feature with its date; the first run records old entries with no date, proved by a test
- [ ] `./factory status` lists the 5 newest ready features, and `./factory report` adds a feature that no done move announced, proved by a test
- [ ] The agreement tells the agent to say at once where a ready feature is and how to try it

## Notes

The user's words, 2026-11-13: "i don't that it is done and i can test it how i can know?" The harness stands alone: the list is in the CLI, and the app only shows it.

## Checks

- 2026-11-13 green: nice npm test (repo root, 783 of 783), node madhoob-harness/scripts/release.mjs --check

## Commits

- 9d942b9 F106 Harness version 50: the user learns at once that a feature is ready to try
