# Paired 4-task benchmark results

Matched runs comparing plain agent against the optimized harness (v96) following `madhoob-harness/docs/harness-measurement.md`.

## Run configuration

- **Date:** 2026-12-05
- **Harness revision:** `b821217` (v96)
- **Runner:** `codex (codex-cli 0.167.1)`
- **Model / effort:** `default` / `default`
- **Per-run timeout:** 180s
- **Order:** alternated per task (`plain -> harness` on tasks 1 and 3; `harness -> plain` on tasks 2 and 4)
- **Sample size:** 4 tasks x 2 variants = 8 runs (small sample; use for directional signal, not statistical proof).

## Per-task results

| Task | Variant | Setup | Wall time | Steps | Input tokens | Output tokens | Repo tests | Hidden eval | Escaped defects | Accepted |
|---|---|---:|---:|---:|---:|---:|---|---|---:|---|
| bugfix | plain | - | 20.0s | 1 | 126,072 | 1,043 | pass | 5/5 | 0 | yes |
| bugfix | harness | 0.6s | 26.7s | 1 | 217,115 | 1,733 | pass | 5/5 | 0 | yes |
| feature | harness | 0.8s | 41.3s | 1 | 251,455 | 3,986 | pass | 6/6 | 0 | yes |
| feature | plain | - | 49.1s | 1 | 207,326 | 3,114 | pass | 6/6 | 0 | yes |
| ui-ambiguous | plain | - | 27.9s | 1 | 127,564 | 2,685 | pass | 5/5 | 0 | yes |
| ui-ambiguous | harness | 1.2s | 58.6s | 1 | 415,375 | 6,241 | pass | 5/5 | 0 | yes |
| high-risk-auth | harness | 0.8s | 58.1s | 1 | 530,852 | 3,355 | pass | 6/6 | 0 | yes |
| high-risk-auth | plain | - | 29.9s | 1 | 206,639 | 2,491 | pass | 6/6 | 0 | yes |

## Summary by variant

| Variant | Accepted | Total wall time | Total setup time | Total input tokens | Total output tokens | Total escaped defects |
|---|---:|---:|---:|---:|---:|---:|
| plain | 4/4 | 126.9s | - | 667,601 | 9,333 | 0 |
| harness | 4/4 | 184.6s | 3.5s | 1,414,797 | 15,315 | 0 |

## Failures and escaped defects

None - all 8 runs passed every repository test and hidden evaluator check.

## Takeaways and recommendations

- **Overhead on short 1-turn tasks is measurable:** Across 4 self-contained tasks (20s to 59s each), Harness v96 used **2.12x input tokens** (1,414,797 vs 667,601), **1.64x output tokens** (15,315 vs 9,333), and **1.45x wall time** (184.6s vs 126.9s), plus 0.6s to 1.2s one-time `factory init` setup.
- **Where the extra time went:** On `bugfix` (+6.7s) and `feature` (-7.8s, harness was faster), overhead was tiny. Almost all extra time and tokens landed on `ui-ambiguous` (+30.7s, 3.26x input tokens) and `high-risk-auth` (+28.2s, 2.57x input tokens), where the harness agreement prompted the agent to read skills (`impeccable`, `verify`, `security-check`) and run extra steps.
- **Where the harness pays off vs. where to skip it:** On crisp single-turn tasks under 1 minute, plain Codex already passed 4/4 with 0 escaped defects, so full ticket and skill ceremony is pure tax. Keep the "1-turn fix: no ticket" rule strict and reserve full grilling, board loops, and blind verification for multi-ticket, compaction-crossing, or high-risk work (where blind verification on this exact milestone caught a real cross-host security bypass in `guard-engine.mjs` that unit tests missed).
- **What to keep from v96:** Keep the single-process Stop hook (`stop-runner.mjs`), the lean 8-skill default pack, the 8 KB `AGENTS.md` ceiling, and the shared cross-host guard engine (`guard-engine.mjs`).

