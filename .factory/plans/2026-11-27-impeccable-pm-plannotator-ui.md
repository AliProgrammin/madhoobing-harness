# Harness v66: Upstream Skills (Grilling + PM + Impeccable) + Plannotator inside Harness UI

## Goal
Replace our custom `grill`, `design-mock`, and `plan-review` skills with 1-line instructions in `AGENTS.md` backed by pinned, unmodified upstream skills (`mattpocock/skills` `grilling`, `phuryn/pm-skills`, `pbakaus/impeccable`), add a mandatory Product Design step after grilling, and integrate Plannotator (Annotate + Code Review) directly into the Harness App UI.

```mermaid
flowchart LR
  G["1. Grill\n(mattpocock/skills grilling, verbatim)"] --> PD["2. Product Design (mandatory)\n(phuryn/pm-skills, verbatim)"]
  PD --> UI["3. UI / Mock\n(pbakaus/impeccable, verbatim)"]
  UI --> PR["4. Plan Review\n(./factory review -> Plannotator)"]
  PR --> B["5. Build + Verify\n(./factory loop + verify)"]
  B --> CR["6. Code Review\n(Plannotator Review in Harness UI)"]
```

## What changes

1. **Vendor `mattpocock/skills` `grilling` verbatim** (pinned at `6f7f7831`, MIT) into `madhoob-harness/templates/basic/.claude/skills/grilling/`.
   - Retire our custom `grill` skill; replace with 1 line in `AGENTS.md` pointing to `.claude/skills/grilling/`.
   - Keep Harness-specific plumbing (`./factory brief`, `## Access` check, `--serves`/`--touches`/`Runs end to end:` slice tickets, `Grilling done. Moving to implementing.`) in `AGENTS.md` / `harness-cli`.
2. **Add mandatory Product Design step after grilling** for new features and greenfield builds.
   - Vendor selected `phuryn/pm-skills` verbatim (pinned at `9af7bfd0`, MIT) into `madhoob-harness/templates/basic/.claude/skills/` (zero edits to upstream `SKILL.md` files).
   - Add 1 line in `AGENTS.md`: after grilling, run Product Design with the vendored `pm-skills`.
3. **Vendor `pbakaus/impeccable` verbatim** (pinned at `2fc5e145`, Apache-2.0) into `madhoob-harness/templates/basic/.claude/skills/impeccable/`.
   - Retire custom `design-mock` skill; replace with 1 line in `AGENTS.md` pointing to `.claude/skills/impeccable/`.
4. **Replace `plan-review` skill with 1 instruction for Plannotator** (`./factory review`).
   - Retire `plan-review` skill; keep `./factory review` (forked Plannotator) and `./factory diagram` intact.
   - Only **1 harness-written core skill** remains (`verify`); upstream skills are tracked cleanly in a vendor manifest with pinned commit SHAs and licenses.
5. **Integrate Plannotator directly into Harness UI (`madhoobing-harness-ui`):**
   - **Open any file in Plannotator** (`plannotator annotate <file>`): action button on Files tree / Editor tab header, Artifacts panel / viewer, and Source Control rows.
   - **Review changes in Plannotator** (`plannotator review` before-and-after diff): button in Source Control header, Editor Changes view, and Workspace top bar.
   - **Clean process lifecycle:** launches forked `plannotator` on ports `4390-4399` (`PLANNOTATOR_SHARE=disabled`, `PLANNOTATOR_NO_DISMISS=1`), opens in Harness Browser or Default Browser, and cleans up spawned processes on close/quit.
6. **Before-and-after review of our own changes:** after building and testing, launch **`plannotator review`** on our git diff so you inspect the exact before-and-after changes in Plannotator before we release v66 and reinstall `/Applications/Harness.app`.

## Decisions

:::question
Which `phuryn/pm-skills` should be vendored verbatim into every new project template?
- [ ] **Focused Product Design pack (10 skills)** — `create-prd`, `opportunity-solution-tree`, `identify-assumptions-new`, `identify-assumptions-existing`, `prioritize-assumptions`, `prioritize-features`, `value-proposition`, `customer-journey-map`, `user-stories`, `job-stories`. Clean context budget (~100 KB, no host trigger truncation). (Recommended)
- [ ] **Discovery + Execution plugins (31 skills)** — all skills from `pm-product-discovery` and `pm-execution` verbatim.
- [ ] **All 69 active skills** — every plugin in `phuryn/pm-skills` except deprecated `pm-ai-shipping` verbatim (warning: ~18 KB of skill descriptions on every turn may truncate Claude Code triggers).
:::

:::question
Also include Matt Pocock's `grill-me` (7-line user-invoked `/grill-me` slash command) alongside `grilling`?
- [ ] **Yes — vendor both `grilling` and `grill-me` verbatim** — lets you trigger `/grill-me` manually while the agent can also invoke `grilling` automatically. (Recommended)
- [ ] **Only `grilling` verbatim** — single folder, no `/grill-me` wrapper.
:::

:::question
Where should clicking "Open in Plannotator" / "Review in Plannotator" in the Harness UI open?
- [ ] **Follow the existing top-bar switch (Harness Browser or Default Browser)** — matches every other page open in Harness App. (Recommended)
- [ ] **Always inside the Harness App Browser pane** — keeps all reviews inside the app window.
- [ ] **Always in Brave Browser** — opens a full browser tab outside the app.
:::

:::question
Should we retire `grill`, `design-mock`, and `plan-review` completely (1 line each in `AGENTS.md`), leaving `verify` as the only harness-written core skill?
- [ ] **Yes — retire all three, 1 line each in `AGENTS.md`** — smallest agreement (<= 8 KB), zero duplicate skill text. (Recommended)
- [ ] **Keep thin wrapper `SKILL.md` files** pointing to `grilling`, `impeccable`, and Plannotator.
:::

## Access
- GitHub (`AliProgrammin`): authenticated (`gh auth status` ok) for fetching pinned `mattpocock/skills`, `pbakaus/impeccable`, and `phuryn/pm-skills`.
- Local `plannotator` fork (`/Users/alihussain/.local/bin/plannotator` `0.29.5-harness`): installed and verified.
- Local `/Applications/Harness.app`: will not quit/reinstall until you approve the final `plannotator review` diff.
