# Product Decisions

Durable choices only: things that stay true after the task that produced them is finished.
One line each, dated, with the reason.

Write a decision here the moment the user makes one ("remove X", "we don't need Y", "keep Z"),
without waiting to be asked. Read this file before merging anything.

- YYYY-MM-DD: <decision> - <why>

Not for: ticket status, progress summaries, debug logs, or temporary notes. Those live in
`tickets/`.
- 2026-08-12: Skills are optional per project, and each skill owns the AGENTS.md text it needs. The agreement is assembled from installed skills inside a `<!-- factory:skills -->` region; anything outside the markers is the project's own and never rewritten.
- 2026-08-28: The `secrets` skill is retired. It is recorded in the CLI's RETIRED list so `factory skills drift` can still name a project that teaches its tool, which is the whole point of retiring a skill rather than deleting every trace of it.
- 2026-08-12: Tickets in review no longer appear in the Artifacts panel. Artifacts holds artifacts; approving happens on the board, and the dashboard keeps its cross-project Needs-you box.
- 2026-08-12: A markdown file opens in preview, and Preview/Edit is one pane at a time rather than a split.
- 2026-08-12: Test logins live in `.factory/credentials.md`, gitignored and the user's own - agents never read or write it. `memory.md`'s "Try it yourself" section holds only urls, account names and seeded data, and is committed.
- 2026-08-12: Which optional skills a new project starts with is an app preference (userData/preferences.json), never harness state - the harness has to keep working with no window open.
- 2026-08-15: The dashboard's Needs-you box scrolls within a capped height instead of growing with its list - the review queue must not push Review sessions and Projects off screen.
- 2026-08-15: In-review tickets are approvable inside the project too: the board's In review cards carry Approve, and the project header points at them. The dashboard box stays the cross-project view; the board is the in-project home (per 2026-08-12, Artifacts still holds none of this).
- 2026-08-15: Mouse-wheel input in the Herder dock reaches the focused terminal application so Claude Code can show earlier conversation messages; xterm's own scrollback remains disabled to avoid stale TUI redraw frames.
- 2026-08-15: All agent output is ASD-STE100 Simplified Technical English - short sentences, active voice, one instruction per sentence. In the template and in every live agreement.
- 2026-08-15: A pasted credential never goes into a file and never gets echoed back. The rule stands on its own, with or without any credential tool.
- 2026-08-15: The keep-going hook holds only sessions that took work (real tool calls running next/ticket move, never prose), stays quiet during background tasks and after `factory pause`, and its budget sits below Claude Code's hard cap of 8. Decided from the GSD/nonstop/goal research: intent is declared, never inferred from text.
- 2026-08-17: The stop-and-ask review gates are a per-project switch, not fixed agreement text. They live in the `review-gates` skill (`optional: true`, `default: on`): every new project starts with them, and `factory skills disable review-gates` removes the paragraph so agents push, deploy, and decide without asking. The keep-going hook drops its gates line when the skill is off. Live projects were migrated in place; the installed app's embedded harness gets this at the next repackage.
- 2026-08-17: In-review does not wait for the user. The agent verifies its own board - blind verification plus browser-qa - and moves green tickets to done itself. A ticket parks for the user only at a review gate, so with review-gates off nothing waits on the user at all; the keep-going hook pushes in-review work instead of holding.
- 2026-08-19: An unchecked skill is unmentionable. Scaffolded files (credentials.md, memory.md, AGENTS.md body) carry no words that belong to an optional skill: a skill's own words live inside the skill and its region section. A test sweeps every file a new project gets and fails on a word that belongs to a skill nobody ticked.
- 2026-08-19: unslop is a harness skill (optional, off by default), ported from pstack with its pattern checklist intact and scoped to deliverable copy - agent reports stay STE.
- 2026-08-19: Opening a project whose vendored harness is older than the app's asks at the door - update before the session, or continue as is - once per app run, gating the dock so an update lands before the session process starts.
