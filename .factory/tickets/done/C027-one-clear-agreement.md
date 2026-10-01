---
id: C027
title: One clear agreement
milestone: M12
blocked-by: [B030, F045, F046, F048, F049]
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

The agreement and skills say each rule once, agree with each other, and stay inside the house writing rules.

## Done when

- [ ] `AGENTS.md` states the question and wait rule in one section, and other places point to it; the file is shorter than before.
- [ ] The stop-hook push text is the item, the hint and one stop rule.
- [ ] Reports say 'live on X' or 'not live yet' (P8). `grill` offers the smallest option first (P13).
- [ ] `harness-cli` no longer says the CLI never runs checks; 'take it' is scoped to the session goal (R4, R8).
- [ ] `browser-qa` uses `screenshot --filename=` and snapshot refs (R5). `adopt` uses `memory add` (R2). `lavish` keeps pages under `.factory/plans/`, uses `--no-open`, never `share` (R3).
- [ ] The simple-english linter passes on `AGENTS.md`.
- [ ] Root copies match the template copies.

## Notes

Do last: B030, F045, F046, F048, F049 change the same text first.

## Commits

- ee2e5ea F045 F046 B031 F048 F049 C027 One clear agreement with defaults, timeouts, heartbeats and safe secrets
- 97949cc F045 F046 B031 F048 F049 C027 Merge the agreement text; list the pre-commit hook, guard only the root credentials file, shorten the push text

## Checks

- 2026-10-01 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs
