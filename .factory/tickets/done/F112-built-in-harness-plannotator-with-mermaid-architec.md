---
id: F112
title: Built-in Harness Plannotator with Mermaid, architecture diagrams, and inline comments (app + standalone)
milestone: M23
blocked-by: []
waiting-on:
owner: agent
touches: [madhoob-harness/bin/factory.mjs, madhoob-harness/templates/basic/.claude/skills/plan-review/, madhoobing-harness-ui/src/]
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

- 2026-11-20 green: vnext-c044-f112 5/5, plan-review 8/8, vitest 240/240, web-check 89/89, Playwright smoke check pass

## Commits

- 10936bb C044 F112 Harness v58: slim AGENTS.md (<=8KB), 4 core skills, built-in Harness Plannotator (review + diagram)
- 986d655 F112 Native Harness Plannotator Review tab in Harness App with local Mermaid, architecture diagrams, and inline comments
