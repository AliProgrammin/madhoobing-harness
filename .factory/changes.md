# Changes

## Latest changes

- **Per-project Browser state in Harness App so switching projects keeps each preview alive** (built - Local repo and web build (desktop app waits for user go)): Each project keeps its own Browser tab URL, console log, and WebContentsView (LRU cap 6) so switching projects never kills or overwrites another project's preview (2026-11-20)
- **Lean Tasks workflow: start/done compound CLI, 3-lane default, conflict-free memory, auto-cleanup** (built - Local repo (harness v57)): Lean 3-lane workflow with ./factory start and compound ./factory done, conflict-free per-decision memory files, 24h stale agent expiry, 14-day untracked artifact auto-prune, milestone fold, and fresh-session nudge (2026-11-20)
- **Auto What Changed behavior feed in CLI, Stop hook, and Harness App** (built - Local repo and web build (desktop app waits for user go)): Every completed task records what changed for a user into .factory/changes.json and .factory/changes.md, engine.mjs enforces a behavior summary on Stop, and the Harness App shows a live Changes panel (2026-11-20)

## Current state

| Feature | Status | Where |
| --- | --- | --- |
| Per-project Browser state in Harness App so switching projects keeps each preview alive | built | Local repo and web build (desktop app waits for user go) |
| Lean Tasks workflow: start/done compound CLI, 3-lane default, conflict-free memory, auto-cleanup | built | Local repo (harness v57) |
| Auto What Changed behavior feed in CLI, Stop hook, and Harness App | built | Local repo and web build (desktop app waits for user go) |
