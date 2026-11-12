---
id: F078
title: Plannotator replaces Lavish in the plan-review skill, one address per review
milestone: M18
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The harness skill `plan-review` shows plans and explanations in Plannotator, with all pages of one review at one address, and Lavish is gone from the harness.

## Done when

- [ ] `templates/basic/.claude/skills/plan-review/SKILL.md` is rewritten for Plannotator: one session per review with every page in it (`plannotator annotate <files> --gate --json`), a fixed port (4390, then 4391 to 4399 when busy) through `PLANNOTATOR_PORT`, `PLANNOTATOR_SHARE=disabled`, no Inbox, no plugin, no hook. A short markdown plan is the default page. A visual page uses the `visual-explainer` skill when it is installed. The standard: the reader understands the page in about 10 seconds.
- [ ] The skill routes by content. A plan: a short markdown plan. An explanation of how something works: a visual page with the `visual-explainer` skill. A system, cloud or network architecture: a diagram with real provider icons from the embedded `architecture-diagrams` tool, placed in the page as an SVG. Each route ends in the same single Plannotator session.
- [ ] The user's `architecture-diagrams` skill (`~/.claude/skills/architecture-diagrams`, the user's own, from beyon-graphify) is embedded in the skill folder as `plan-review/architecture-diagrams/` without its `.venv`: `SKILL.md` as a reference file, `scripts/`, `src/` and `docs/`. Its Python environment is made on first use inside the project at `.factory/state/architecture-diagrams/.venv` (gitignored), never globally. When `dot` (Graphviz) is missing, the skill names `brew install graphviz` and falls back to a `visual-explainer` flow drawing. Proved by one real diagram rendered in a temp project.
- [ ] When the `plannotator` binary is missing, the skill names the install command (`curl -fsSL https://plannotator.ai/install.sh | bash -s -- --minimal`) and hands over the file path. The harness installs nothing (D015).
- [ ] The agent reads the JSON result of the command: `approved` means go, `annotated` means apply each comment and open the same session again. The skill says how to run it under Claude Code (background job with a timeout) and under Codex (foreground).
- [ ] `AGENTS.md` ("Pages stay on this machine" and the skills list), the `browser` skill, the `grill` skill, the marketing template and the CLI help name Plannotator and no longer name Lavish.
- [ ] The Codex Lavish hook (`codex-lavish.mjs`), its wiring in `codex.mjs` and `.codex/hooks.json`, and its tests are removed. `factory update` removes the old hook file and its wiring from a project that has them, and leaves a project's own hooks alone. Proved by a test.
- [ ] The root copies (`AGENTS.md`, `.claude/skills/`, `.factory/hooks/`, `.factory/cli.mjs`) and `madhoobing-harness-ui/resources/harness` match the template. Version 31, with notes, hashes and the template lock in step.
- [ ] `nice npm test` at the root exits 0 through `./factory verify run --heavy`.
- [ ] A dry run of `factory update` on a clone of orlan-codex (v23) and of beyonway-surf (v27) shows the hook removal and no loss of project content.

## Notes

- 2026-11-12 The user added: "i think it is also great to embed this skill /architecture-diagrams in the skill that we are creating instead of lavish".

- Decision: the entry that superseded D027 on 2026-11-12. Read it first: `./factory memory list | tail -3`.
- Not in this ticket: the Lavish panel of the app (`madhoobing-harness-ui/src/core/lavish.ts`, Dashboard, store). The app keeps working with no Lavish session. A follow-up ticket replaces the panel.
- Not in this ticket: the rollout to projects. The user gives the go for each rollout.
- D086 and D088 (Lavish and Codex) are retired when this ticket is done.
- Touch points found by grep on 2026-11-12: `plan-review/SKILL.md` (14 hits), `codex-lavish.mjs` (18), `factory.mjs` (9), `stop-hook.test.mjs` (7), `agreement.test.mjs` (5), `codex-lavish-global.test.mjs` (4), `AGENTS.md` (3), `browser/SKILL.md` (3), `codex.mjs` (2), the marketing template (2), `fixtures/agreement-v11.md` (an old fixture: leave it).

## Checks

- 2026-11-12 green: nice node --test test/plan-review.test.mjs exit 0, 9/9 (my run), nice node --test test/stop-hook.test.mjs exit 0, 37/37 (my run), cmp cli mirror equal, bundle diff only the excluded files (my run), ./factory verify run --heavy nice npm test exit 0, 571 pass (agent run; caffeinate test flaky, F079 fixes it)

## Commits

- a3809dc F078 board: Plannotator replaces Lavish, decision and ticket
- 05d0d66 F078 board: the skill embeds the architecture diagrams
- e1a1239 F078 plan-review uses Plannotator at one address and embeds architecture-diagrams; Lavish and the Codex Lavish hook are removed (version 31)
