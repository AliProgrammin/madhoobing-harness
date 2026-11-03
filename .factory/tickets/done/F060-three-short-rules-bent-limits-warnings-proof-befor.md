---
id: F060
title: Three short rules: bent limits, warnings, proof before ready
milestone: M15
blocked-by: [F059]
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

Agents ask before they bend a limit, never cut a warning to stay short, and list their proof before they say ready.

## Done when

- [x] The template `AGENTS.md`, the root `AGENTS.md` and `madhoobing-harness-ui/AGENTS.md` carry 3 rules: (1) bending a stated limit, budget or rule is always a question, or a `ticket wait` after the handoff; (2) a warning, a risk or an uncertainty is never cut to keep a reply short; (3) before "ready", "done" or "ship", list each command, its exit code, where it ran, and what was not checked.
- [x] The rules add 8 lines or fewer, in Simplified Technical English (`simple-english` lint passes on the new lines).
- [x] `npm test` passes, including the agreement tests and the shipped-hash list.

## Notes

Audit edits H2, H7, H15, cut to one line each where possible. Speed first (D137): no new step, no hook.

## Checks

- 2026-11-03 green: nice npm test (566 pass, 0 fail, exit 0)

## Commits

- a863bd3 F060 Three short rules: bent limits, warnings, proof before ready
- 2b37954 F060 Rank the project rules in the instruction priority list
