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
- [ ] The card shows the question, its context, numbered options and the marked default. A number key selects an option.
- [ ] The app writes the answer through the CLI. A waiting agent gets it: a test with a real agent session proves it.
- [ ] An option that deletes, deploys or spends money is never the default and has no one-key answer.
- [ ] A plan with more than one question still opens the plan review page.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned
