# Changes

## Latest changes

- **3 mocks of the new home: one list of what waits on you, for all projects** (built - local mock pages in .factory/artifacts/design/projects-column): The user selected the layout of the new home after 3 rounds of mocks: a projects column in the workspace (2026-12-02)
- **The attention rule: each check-in says what the work is, what is asked, and what occurs with no answer** (live - live in all 10 projects, harness version 74): A question carries its context and a default, the CLI warns when one is missing, and the grilling skill lists what the agent decided itself (2026-12-02)
- **Attention numbers in the status command** (live - live in all 10 projects, harness version 74): factory status shows the attention numbers of the last 7 days: blocked minutes, median answer time, questions, share of default answers (2026-12-02)
- **Memory rules and limits: a type for each line, a warning on a similar line, a last-used date** (live - live in all 10 projects, harness version 74): Each memory line can have a type, the CLI warns on a similar line, and memory list marks a line that no session used for 30 days or that is past its check date (2026-12-02)
- **Harness-level checks: remote enforcement in cloud-guard, verify run, config, AGENTS.md, and Agentic-lab pre-push** (live - Live on all 9 repos (v60) and Agentic-lab): Added harness-level checks: remote (+ optional remote-check: <cmd>) in .factory/config: cloud-guard denies local tests/lint/typecheck/build/Docker and unsafe local-test git pushes, verify run enforces --remote or runs remote-check, pre-push skips local laptop gates when checks: remote is set, rolled out v60 to all 8 active projects, and enabled checks: remote in Agentic-lab so git push skips local tests cleanly (2026-11-22)
- **Brownfield trust: ./factory scout, init --quarantine, Verify Before Trusting adopt, v59 rollout, and desktop app install** (live - Live on /Applications/Harness.app and all 9 harness repos (v59)): Added ./factory scout, ./factory init --quarantine, automatic brownfield trust banner in ./factory next, Verify Before Trusting in adopt and verify, rolled out v59 to all 8 active projects with beyon-cyber wired into the 6 Beyon projects, and packaged + installed the signed Harness desktop app to /Applications/Harness.app (2026-11-21)
- **Split factory.mjs monolith into src/ modules, build-time bundle, and fast in-process tests** (built - Local repo (harness v58)): Split factory.mjs into 11 modules under madhoob-harness/src/ (max 1,181 lines) with deterministic build-cli.mjs, stopped tracking 591 duplicate bundle files via automatic sync:harness, and sped up madhoob-harness npm test to 49s (731/731 pass) (2026-11-20)
- **Built-in Harness Plannotator with Mermaid, architecture diagrams, and inline comments (app + standalone)** (built - Local repo and web build (desktop app waits for user go)): Built-in Harness Plannotator works natively in the Harness App Review tab and standalone via ./factory review + ./factory diagram, with Lavish cards, decision pickers, local Mermaid pan/zoom, architecture SVG/PNG zoom, and inline comments saved to .review.json (2026-11-20)
- **Shrink AGENTS.md to <= 8 KB and trim shipped skills from 16 to 4 core skills** (built - Local repo (harness v58)): AGENTS.md shrunk from 17.5KB to 7.9KB (0 STE lint issues), default skills trimmed from 16 to 4 core skills (grill, plan-review, design-mock, verify with 6-item security check), duplicate frontend-design retired, parallel rules folded into slot/next hints (2026-11-20)
- **Per-project Browser state in Harness App so switching projects keeps each preview alive** (built - Local repo and web build (desktop app waits for user go)): Each project keeps its own Browser tab URL, console log, and WebContentsView (LRU cap 6) so switching projects never kills or overwrites another project's preview (2026-11-20)
- **Lean Tasks workflow: start/done compound CLI, 3-lane default, conflict-free memory, auto-cleanup** (built - Local repo (harness v57)): Lean 3-lane workflow with ./factory start and compound ./factory done, conflict-free per-decision memory files, 24h stale agent expiry, 14-day untracked artifact auto-prune, milestone fold, and fresh-session nudge (2026-11-20)
- **Auto What Changed behavior feed in CLI, Stop hook, and Harness App** (built - Local repo and web build (desktop app waits for user go)): Every completed task records what changed for a user into .factory/changes.json and .factory/changes.md, engine.mjs enforces a behavior summary on Stop, and the Harness App shows a live Changes panel (2026-11-20)

## Current state

| Feature | Status | Where |
| --- | --- | --- |
| 3 mocks of the new home: one list of what waits on you, for all projects | built | local mock pages in .factory/artifacts/design/projects-column |
| The attention rule: each check-in says what the work is, what is asked, and what occurs with no answer | live | live in all 10 projects, harness version 74 |
| Attention numbers in the status command | live | live in all 10 projects, harness version 74 |
| Memory rules and limits: a type for each line, a warning on a similar line, a last-used date | live | live in all 10 projects, harness version 74 |
| Harness-level checks: remote enforcement in cloud-guard, verify run, config, AGENTS.md, and Agentic-lab pre-push | live | Live on all 9 repos (v60) and Agentic-lab |
| Brownfield trust: ./factory scout, init --quarantine, Verify Before Trusting adopt, v59 rollout, and desktop app install | live | Live on /Applications/Harness.app and all 9 harness repos (v59) |
| Split factory.mjs monolith into src/ modules, build-time bundle, and fast in-process tests | built | Local repo (harness v58) |
| Built-in Harness Plannotator with Mermaid, architecture diagrams, and inline comments (app + standalone) | built | Local repo and web build (desktop app waits for user go) |
| Shrink AGENTS.md to <= 8 KB and trim shipped skills from 16 to 4 core skills | built | Local repo (harness v58) |
| Per-project Browser state in Harness App so switching projects keeps each preview alive | built | Local repo and web build (desktop app waits for user go) |
| Lean Tasks workflow: start/done compound CLI, 3-lane default, conflict-free memory, auto-cleanup | built | Local repo (harness v57) |
| Auto What Changed behavior feed in CLI, Stop hook, and Harness App | built | Local repo and web build (desktop app waits for user go) |
