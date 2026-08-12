# Product Decisions

Durable choices only: things that stay true after the task that produced them is finished.
One line each, dated, with the reason.

Write a decision here the moment the user makes one ("remove X", "we don't need Y", "keep Z"),
without waiting to be asked. Read this file before merging anything.

- YYYY-MM-DD: <decision> - <why>

Not for: ticket status, progress summaries, debug logs, or temporary notes. Those live in
`tickets/`.
- 2026-08-12: Skills are optional per project, and each skill owns the AGENTS.md text it needs. The agreement is assembled from installed skills inside a `<!-- factory:skills -->` region; anything outside the markers is the project's own and never rewritten.
- 2026-08-12: The `secrets` skill (Automic Vault) is off by default - a new or adopted project gets nothing about the vault in its agreement unless it is ticked.
- 2026-08-12: Tickets in review no longer appear in the Artifacts panel. Artifacts holds artifacts; approving happens on the board, and the dashboard keeps its cross-project Needs-you box.
- 2026-08-12: A markdown file opens in preview, and Preview/Edit is one pane at a time rather than a split.
- 2026-08-12: Test logins live in `.factory/credentials.md`, gitignored and the user's own - agents never read or write it. `memory.md`'s "Try it yourself" section holds only urls, account names and seeded data, and is committed.
- 2026-08-12: Which optional skills a new project starts with is an app preference (userData/preferences.json), never harness state - the harness has to keep working with no window open.
