---
id: C039
title: The record is true: old decisions retired, the nested board removed, the README and the web plan view corrected
milestone: M22
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The record of this repository says what is true now.

## Why

The plan of 12 Nov had a step 4 that was never started. The memory index has over 130 lines, and its target is 120. `.factory/artifacts/audit-2026-11-10/decisions-1.md` and `decisions-2.md` list the decisions that are no longer true.

## Done when

- [x] Each decision that the two audit files mark as no longer true, superseded or duplicate is retired or superseded with the CLI (`./factory memory retire <id> "<why>"`, `memory supersede`), with the reason from the audit. A decision of the user that still holds is not touched. When in doubt, it stays and the ticket names it.
- [x] D016 is rewritten as the audit says, by `memory supersede`, so that it agrees with D134 and D159.
- [x] The memory index is under 120 lines, or the ticket says which entries keep it above and why.
- [x] The nested board `madhoobing-harness-ui/.factory/` and the old `madhoobing-harness-ui/AGENTS.md` are removed, after a check of what still reads them (skills listed as `madhoobing-harness-ui:*`, scripts, the app). Tickets or decisions there that are still open and true move to the root board first. The ticket lists what moved and what went.
- [x] The root `README.md` has no board ids (`./factory verify ids` exits 0 for it) and names the folders that exist now. `madhoobing-harness-ui/README.md` names `src/core/` where it said `src/main/`.
- [x] In web mode the app sets the Plannotator settings cookies before the first page, as the desktop app does (`ensurePreview` in `src/main/index.ts`), so the 'Choose how plans look' dialog does not cover a plan. A check step proves it.
- [x] `npm run typecheck` and the unit tests of `madhoobing-harness-ui` exit 0, and the harness suite still passes.

## Record

Memory index: 131 lines before, 118 after (target 120).

Retired (16): D049, D051, D052, D065, D071, D090, D091, D092, D093, D094, D097, D106, D110, D112, D115, D128. Each has its reason in `.factory/memory-archive.md`.

Merged (6 lines): D001+D020 into D172, D068+D040 into D173, D070 keeps D043's rule (D043 retired), D084+D085 into D174, D095+D096 into D175, D103+D102 into D176.

Rewritten to match the code (supersede): D016 into D162 (agrees with D134 and D159), D008 into D163, D017 into D164, D009 into D165, D056 into D166, D075 into D167, D006 into D168, D015 into D169, D114 into D170, D067 into D171 (D159 replaces it for new installs).

Moved from the old app board: its D001, D003+D008, D004, D006, D007, D009, D013, D015 and D017 became D177 to D185. Its D002, D005, D010, D011, D012, D014 and D016 were already covered by root decisions (D033, D107, D031, the stop-hook decisions, D013, the unslop rule).

Kept, and why:

- D012 and D019: the audit says the user must decide (accept the keyword table of cloud questions, or require --to; list each agent skill or not).
- D081, D083, D098, D099, D100, D101: the cloud runner rules. D113 says the runner is "likely" destroyed. They go when the user says the runner is gone.
- D005, D057, D058, D059, D060, D063, D072, D125, D144: the audit marks them unclear, not stale.
- D089: it still holds; it lives in the personal Codex file too.
- D138: the audit proposes a split; that needs the user, because parts of it are standing rules.
- D107: it cites ids of other projects (D094, D159). Not changed.

Old app board (`madhoobing-harness-ui/.factory`, version 23) and its harness files: removed with git rm. That is `.factory/`, `AGENTS.md`, `CLAUDE.md`, `.claude/` (old copies of the root skills, settings and output style), `.codex/`, `.opencode/`, `.githooks/` and the `factory` shim. Nothing reads them: a grep of `src`, `scripts`, `test`, `package.json`, `madhoob-harness/` and the root skills finds only fixture projects, and the root skill `harness-version-change` line, which now names only the installed app. The app check scripts wrote screenshots to `madhoobing-harness-ui/.factory/artifacts/e2e/`; they now write to the root `.factory/artifacts/e2e/`, like `editor-check.mjs` and `milestone-check.mjs`. The 50 old screenshots moved there (gitignored). The `.factory` lines of the app `.gitignore` went.

Its open tickets: B009, B010, B012 and C007 still occur with the current CLI, and B017 is still true. They are parked in M22 under "Parked findings", with B011, B013, B014, B015, F016, F018, C009 and C011, which are title-only stubs. Gone as no longer true: F012 (the badge now asks the CLI), F013 and F014 (gates and doctor, against D162 and D134), F015 (claims and slots exist), F017 (Lavish left, D146), B016 (the skill text changed), C008 (D014 decides it), C010 (D033, unslop is listed), and C001 (the August mock). Their text stays in git history.

## Commits

- cfba2b8 F100 F101 F102 C038 F103 B070 C039 C040 board: the tickets for the rest of the plan
- 04cd0ba C039 memory: retire 22 decisions that are no longer true and rewrite 11 to match the code
- dda38c6 C039 record: remove the old app board, move its true decisions to the root, correct the READMEs, give web previews the Plannotator settings cookies
- 0ef0834 C039 board: Done when list checked; editor check 174 pass, harness suite 706 pass, app unit tests 210 pass
- 246d09c C039 board: to in-review

## Checks

- 2026-11-13 green: cd madhoobing-harness-ui && nice npm run typecheck (exit 0), cd madhoobing-harness-ui && nice npx vitest run --minWorkers=1 --maxWorkers=4 (exit 0, 210 tests), factory verify run --heavy editor-check (exit 0, 174 checks), npm test at the root on HEAD dda38c6 in a clean worktree (exit 0, 706 tests)
