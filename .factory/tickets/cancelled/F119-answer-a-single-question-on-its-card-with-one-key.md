---
id: F119
title: Answer a single question on its card with one key
milestone: M24
blocked-by: [F116]
waiting-on:
owner: agent
---

## Goal

The user answers a question from an agent in the app, without the terminal.

## Done when

- [ ] `factory ask` and `factory ticket wait` take options and a default, in the same form as a question block of a plan.
- [ ] A single question opens the answer card that the plan review page has already. No second card is built in the app: the same card works for Claude Code, Codex and each other agent host (user, 2026-12-02).
- [ ] The card shows the question, its context, the options and the marked default.
- [ ] The app writes the answer through the CLI. A waiting agent gets it: a test with a real agent session proves it.
- [ ] An option that deletes, deploys or spends money is never the default and has no one-key answer.
- [ ] A plan with more than one question still opens the plan review page.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Notes

Cancelled on 2026-12-02. The user decided that a single question uses the question tool of the agent host (Claude Code, Codex, OpenCode, pi), inside its own session, and that the app builds no answer card. Harness version 74 has this rule in the harness-cli skill. The app part, to show which project needs the user and to open that session, is in ticket F118.
