### D197 - 2026-11-22 - Remote checks enforcement: checks: remote in .factory/config

User requested 2026-11-22 after Agentic-lab ran pre-push local tests/Docker on the laptop: add harness-level checks: remote (+ optional remote-check: <cmd>) in .factory/config. cloud-guard.mjs blocks local test/lint/typecheck/build/docker-up commands and local-test git pushes, verify run enforces --remote or runs remote-check, and pre-push skips local laptop gates when checks: remote is set.
