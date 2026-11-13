---
id: F103
title: Past sessions are graded for lessons, and a rule is tested before it stays
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The harness learns from past sessions without a hook, and a rule earns its place in the agreement.

## Why

User decision of 9 Nov (D144, session grading) and the idea of the ECC GateGuard lab. Facts of 13 Nov: Forge has 96 done tickets and 0 learned skills; one learned skill in igrafx-trial is a pile of 62 long lines from 12 tickets.

## Done when

- [x] The `verify` skill has the procedure 'Grade past sessions': where the session records of each host are, the rubric (a wrong guess, a false done, work given to the user, a repeated correction, a repeated procedure with no skill), and the three outputs as tickets: lessons that no agent wrote, learned skills to split or cut, skills that no session opened.
- [x] The `harness-cli` skill bounds a learned skill: one procedure, at most 40 lines, steps not facts. A lesson that is only a fact goes to `memory.md`.
- [x] The `verify` skill has the procedure 'Test a rule': the same task three times with the rule, without it, and with a dummy rule of the same length; what to measure; and that a rule with no effect leaves the agreement.
- [x] No new command and no hook. A test proves that the sections exist and that the agreement did not grow.
- [x] The full suite passes and `release.mjs --check` exits 0, as a new harness version.

## Commits

- cfba2b8 F100 F101 F102 C038 F103 B070 C039 C040 board: the tickets for the rest of the plan
- 897dfad C038 F100 F101 F102 F103 Harness version 45: a smaller harness, the recipe and feature map, steps by kind, the new-user pass, session grading

## Notes

Released in harness version 45 (commit 897dfad).

- verify: "Grade past sessions" (the record folders of Claude Code, Codex, Cursor and OpenCode as
  found on this machine, the 5-point rubric, the 3 ticket outputs) and "Test a rule" (3 runs with
  the rule, 3 without, 3 with a dummy rule; a rule with no effect leaves).
- harness-cli: a learned skill is one procedure, at most 40 lines, steps and not facts; a fact
  goes to memory.md.
- No command, no hook. Test: lean.test.mjs F103 (failed before the text), which also holds the
  agreement at 17,176 bytes or less and the hook folder at 9 files.

## Checks

- 2026-11-13 green: nice npm test (in madhoob-harness, 721 of 721), node madhoob-harness/scripts/release.mjs --check
