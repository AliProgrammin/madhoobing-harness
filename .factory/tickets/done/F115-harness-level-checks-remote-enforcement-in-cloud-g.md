---
id: F115
title: Harness-level checks: remote enforcement in cloud-guard, verify run, config, AGENTS.md, and Agentic-lab pre-push
milestone: M23
blocked-by: []
waiting-on:
owner: agent
touches: [madhoob-harness/src/, madhoob-harness/templates/basic/, madhoob-harness/test/]
---

## Goal

One sentence on what has to become true.

## Done when

- [ ] Something you can observe being true or false
- [ ] Another one

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Checks

- 2026-11-22 green: release --check ok, madhoob-harness npm test 742/743 (0 fail), Agentic-lab pre-push exits 0 without starting Docker or local tests

## Commits

- 661a687 F115 Harness v60: checks: remote enforcement in cloud-guard, verify run, pre-push, config, and AGENTS.md
