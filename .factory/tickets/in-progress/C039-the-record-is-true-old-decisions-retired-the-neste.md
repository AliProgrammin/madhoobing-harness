---
id: C039
title: The record is true: old decisions retired, the nested board removed, the README and the web plan view corrected
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: record
---

## Goal

The record of this repository says what is true now.

## Why

The plan of 12 Nov had a step 4 that was never started. The memory index has over 130 lines, and its target is 120. `.factory/artifacts/audit-2026-11-10/decisions-1.md` and `decisions-2.md` list the decisions that are no longer true.

## Done when

- [ ] Each decision that the two audit files mark as no longer true, superseded or duplicate is retired or superseded with the CLI (`./factory memory retire <id> "<why>"`, `memory supersede`), with the reason from the audit. A decision of the user that still holds is not touched. When in doubt, it stays and the ticket names it.
- [ ] D016 is rewritten as the audit says, by `memory supersede`, so that it agrees with D134 and D159.
- [ ] The memory index is under 120 lines, or the ticket says which entries keep it above and why.
- [ ] The nested board `madhoobing-harness-ui/.factory/` and the old `madhoobing-harness-ui/AGENTS.md` are removed, after a check of what still reads them (skills listed as `madhoobing-harness-ui:*`, scripts, the app). Tickets or decisions there that are still open and true move to the root board first. The ticket lists what moved and what went.
- [ ] The root `README.md` has no board ids (`./factory verify ids` exits 0 for it) and names the folders that exist now. `madhoobing-harness-ui/README.md` names `src/core/` where it said `src/main/`.
- [ ] In web mode the app sets the Plannotator settings cookies before the first page, as the desktop app does (`ensurePreview` in `src/main/index.ts`), so the 'Choose how plans look' dialog does not cover a plan. A check step proves it.
- [ ] `npm run typecheck` and the unit tests of `madhoobing-harness-ui` exit 0, and the harness suite still passes.

## Commits

- cfba2b8 F100 F101 F102 C038 F103 B070 C039 C040 board: the tickets for the rest of the plan
