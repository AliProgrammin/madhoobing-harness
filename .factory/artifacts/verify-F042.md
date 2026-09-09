# F042 independent review

Date: 2026-09-09
Scope: fresh-project, CLI, template, skill ownership, app wiring, and a small marketing forward-test.
The ticket Notes, implementation plan, git diff, and commits were not read.

## Verdict

READY on the focused CLI/template review, with the earlier app-launch failure retained as historical evidence. A fresh marketing project now has neutral memory and update/context preservation passes. Root reports the corrected app run green; that is marked as root-observed below, not as a run performed in this review.

## Evidence

- `node madhoob-harness/bin/factory.mjs create /tmp/mkt-f042-tSQpDK --template marketing` exited 0 and produced a marketing project. `.factory/config` contains `template: marketing`; the output listed the marketing setup next step.
- The generated project contained `AGENTS.md`, `README.md`, shared `.factory` board/memory/hooks, and the marketing skills and tool references. `marketing-setup` lists business model, markets, audience, claims, brand, measures, activities, suppliers, budget, owners, access, and stop conditions. `marketing-work` routes content, events, offline work, and budgets. `marketing-operations` covers suppliers, events, PR, internal communication, and planned/committed/actual spend. `marketing-tools` and `tool-onboarding.md` cover Firecrawl and Higgsfield without requiring setup credentials or silent credit spend.
- Fresh follow-up creation generated neutral `.factory/memory.md`: it contains no staging-login placeholder, company, account, or service data. The basic source template still contains a generic staging-login placeholder, but the marketing overlay replaces generated memory with neutral content.
- `node madhoob-harness/bin/factory.mjs init /tmp/mkt-f042-existing-bivFjO --template marketing --json` exited 0 on an existing git repository. A pre-existing `context.md` remained byte-for-byte unchanged. The result reported `next.kind: marketing-setup`.
- Skill ownership was tested with the source CLI: `skills disable --project ... social --json` exited 0 and removed the skill; `skills enable --project ... social --json` exited 0 and restored it. This proves the source-harness switch path. The vendored project CLI correctly cannot enable a missing skill because it has no template source.
- A forward-test ticket for “Plan local service open day” was created, moved to `in-progress`, and received a check record. The factory board remained usable for a service-company event activity request.
- Fresh-project follow-up: `factory create ... --template marketing` exited 0; generated `factory next --json` returned `action: plan` with a `marketing-setup` hint. After adding `.agents/product-marketing.md` and a company-owned file, `factory update ... --json` exited 0 with `updated: false`; both files and `template: marketing` remained unchanged.
- The app wiring is present in `madhoobing-harness-ui/src/renderer/src/components/NewProject.tsx`: Market maps to `kind === 'market'`, passes `marketing` to skills/create/init, and presents `marketing-setup`. `madhoobing-harness-ui/src/core/factory.ts` maps `market` to `marketing` for CLI calls.
- `node madhoobing-harness-ui/scripts/create-check.mjs` failed before its assertions because Playwright could not launch Electron: `electron.launch: Process failed to launch` and `kill EPERM`. This is an environment/app-check failure, not evidence that the Market path passes.
- Root-observed (not rerun here): from the corrected UI working directory, `create-check.mjs` exited 0 with 34 checks; `skills-check` reported 23/23; `update-check` reported 40/40 on serial retry. Optional Herdr check was explicitly skipped because the daemon was absent. Root reports UI evidence at `madhoobing-harness-ui/.factory/artifacts/e2e/13-new-project.png` and `14-created.png`.
- Packaged source includes `madhoob-harness/templates/marketing/`, `.template.json`, `VENDOR.md`, and the vendored marketing skills. The basic template remains present under `madhoob-harness/templates/basic/`.

## Requirement result

- CLI create/init and app Market selection: CLI and source wiring pass by inspection and temp-project execution; root-observed app checks are green.
- Fresh guidance, broad marketing coverage, licensed skills, no Lavish requirement: pass. The follow-up generated memory is neutral and the marketing README says Lavish is not required.
- Firecrawl/Higgsfield setup without credentials/spend/publishing scope: pass by document inspection.
- Updates and skill switches preserve context/project files: init preservation, source-CLI skill switching, and fresh update/context preservation pass.
- Portable copied project and Node/agent instructions: generated project includes `factory`, `AGENTS.md`, `CLAUDE.md`, `.codex/hooks.json`, and `.opencode`; basic CLI help ran successfully. The copied project's own CLI cannot enable a disabled skill, by design, because templates are absent.
- Packaged marketing source and basic template: pass by file inspection.

## Review notes

- The original app-check failure remains historical: `create-check.mjs` failed in the first environment because Electron could not launch. Root's corrected run is green by report, with screenshots listed above.
- The unrelated web suite terminal clipboard failure (78/79) is recorded in `M000`; it is outside this ticket and does not change this focused verdict.
