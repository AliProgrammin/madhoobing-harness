---
id: F059
title: Agreement splits: AGENTS.md is harness-only, project rules live in .factory/project.md
milestone: M15
blocked-by: []
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

Each harness project keeps its own rules in `.factory/project.md`, so `factory update` can always bring `AGENTS.md` to the newest harness version without loss.

## Done when

- [ ] `factory init` on a new project writes `.factory/project.md` (a short scaffold), and the template `AGENTS.md` imports it near the top, so Claude Code, Codex, Cursor and OpenCode read it in each session. Proved by a CLI test.
- [ ] `factory update` on a project whose `AGENTS.md` matches any shipped version rewrites it to the current version and leaves `.factory/project.md` untouched. Proved by a test.
- [ ] `factory update` on a project whose `AGENTS.md` has extra lines does not overwrite it. It prints the extra lines and says to move them to `.factory/project.md`. After the lines move, the next update refreshes it. Proved by a test.
- [ ] The Next.js block (`<!-- BEGIN:nextjs-agent-rules -->` to `<!-- END:nextjs-agent-rules -->`) and the skills region survive an update, and do not count as extra lines. Proved by a test.
- [ ] A project adopted with `.factory/working-agreement.md` (its own AGENTS.md kept) still works, and `project.md` is not created twice.
- [ ] `npm test` at the repo root passes, and the vendored `.factory/cli.mjs` matches `madhoob-harness/bin/factory.mjs` (D037).

## Notes

Decision D137 (memory). Code today: `refreshAgreement` and `strippedAgreement` in `madhoob-harness/bin/factory.mjs` (about line 2700), `placeAgreement` (about 1818), `SHIPPED_AGREEMENT_HASHES` and `PRIOR_AGREEMENT_HASHES`, `writeRegion`.
On 3 Nov: Agentic-lab and igrafx-trial are "kept as yours"; workvivo, atlas-platform, cg-dev and rota hold an old shipped text; orlan-claude and beyonway-surf are current.

## Commits

- 4e57b11 M15 board: milestone and tickets F059-F063
- c8ab694 F059 AGENTS.md is harness-only; project rules live in .factory/project.md

## Checks

- 2026-11-03 green: nice npm test (566 pass, exit 0, run by the F059 agent and again after F060)
