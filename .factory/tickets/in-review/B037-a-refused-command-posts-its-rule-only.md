---
id: B037
title: A refused command posts its rule only
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

A refused command never sends any part of the command to Orbit.

## Done when

- [ ] The admin comment for a refused command holds the session and the rule only, proved by `factory-bridge/test/bridge.test.mjs`.

## Notes

From the blind verification of B034: `PGPASSWORD=... psql` posted the secret as the first word. Round 1.

## Commits

- 768d70f B036 B037 Refuse any project name with a slash, strip forms, post only the rule of a refused command

## Checks

- 2026-10-01 green: npx vitest run (madhoobing-harness-ui), node --test factory-bridge/test/*.test.mjs
