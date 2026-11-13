---
id: B068
title: A second review tab does not hang: each review gets its own address
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

A review that opens after an earlier one is reachable even when the old browser tab is still open.

## Why

On 13 Nov a review hung in Brave. Plannotator holds 3 streams per tab and a browser allows 6 connections per host. The tab of the earlier review connected again to the next review on port 4390, so the new tab could not load.

## Done when

- [ ] `review.mjs` does not reuse the port of the last review of this machine: it takes the next free port in 4390-4399 after the last one used, and records it in `.factory/state/`. A test proves two reviews in a row get different ports.
- [ ] The address goes to `.factory/state/browser.url` and to the output, as today.
- [ ] The `plan-review` skill says the range of the ports.
- [ ] The full suite passes and `release.mjs --check` exits 0, as harness version 43.

## Commits

- fee1fb7 B067 F094 F095 F096 B068 C037 F097 F098 board: milestone M22, the plan and its first tickets; decisions D157 to D159
- e73066c B067 F094 F095 F096 B068 C037 F099 harness version 43: the stop hook lists ready work one time, tickets name their files, help is shorter, update keeps one backup, size lists and cleans waste, verify ids reads strings, each review gets its own port
- be193ad B067 F094 F095 F096 B068 C037 F099 board: to in-review
