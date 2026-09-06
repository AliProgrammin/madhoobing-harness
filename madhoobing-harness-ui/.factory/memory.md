# Memory

Decisions that stay true after the task that produced them. Read the Index at the start of a session. Open an entry with `factory memory show <id>` when a ticket touches it. Write a decision the moment the user makes one with `factory memory add`.

## Index

One line per live decision, newest last. Generated: `factory memory index` rebuilds it, `factory memory supersede` retires a line.

- D001 2026-08-12 - Skills are optional per project, and each skill owns the AGENTS.md text it needs
- D002 2026-08-28 - The secrets skill is retired
- D003 2026-08-12 - Tickets in review no longer appear in the Artifacts panel
- D004 2026-08-12 - A markdown file opens in preview, and Preview/Edit is one pane at a time rather than a...
- D005 2026-08-12 - Test logins live in .factory/credentials.md, gitignored and the user's own - agents nev...
- D006 2026-08-12 - Which optional skills a new project starts with is an app preference (userData/preferen...
- D007 2026-08-15 - The dashboard's Needs-you box scrolls within a capped height instead of growing with it...
- D008 2026-08-15 - In-review tickets are approvable inside the project too: the board's In review cards ca...
- D009 2026-08-15 - Mouse-wheel input in the Herder dock reaches the focused terminal application so Claude...
- D010 2026-08-15 - All agent output is ASD-STE100 Simplified Technical English - short sentences, active v...
- D011 2026-08-15 - A pasted credential never goes into a file and never gets echoed back
- D012 2026-08-15 - The keep-going hook holds only sessions that took work (real tool calls running next/ti...
- D013 2026-08-17 - The stop-and-ask review gates are a per-project switch, not fixed agreement text
- D014 2026-08-17 - In-review does not wait for the user
- D015 2026-08-19 - An unchecked skill is unmentionable
- D016 2026-08-19 - unslop is a harness skill (optional, off by default), ported from pstack with its patte...
- D017 2026-08-19 - Opening a project whose vendored harness is older than the app's asks at the door - upd...

## Entries

### D001 - 2026-08-12 - Skills are optional per project, and each skill owns the AGENTS.md text it needs

Skills are optional per project, and each skill owns the AGENTS.md text it needs. The agreement is assembled from installed skills inside a `<!-- factory:skills -->` region; anything outside the markers is the project's own and never rewritten.

### D002 - 2026-08-28 - The secrets skill is retired

The `secrets` skill is retired. It is recorded in the CLI's RETIRED list so `factory skills drift` can still name a project that teaches its tool, which is the whole point of retiring a skill rather than deleting every trace of it.

### D003 - 2026-08-12 - Tickets in review no longer appear in the Artifacts panel

Tickets in review no longer appear in the Artifacts panel. Artifacts holds artifacts; approving happens on the board, and the dashboard keeps its cross-project Needs-you box.

### D004 - 2026-08-12 - A markdown file opens in preview, and Preview/Edit is one pane at a time rather than a...

A markdown file opens in preview, and Preview/Edit is one pane at a time rather than a split.

### D005 - 2026-08-12 - Test logins live in .factory/credentials.md, gitignored and the user's own - agents nev...

Test logins live in `.factory/credentials.md`, gitignored and the user's own - agents never read or write it. `memory.md`'s "Try it yourself" section holds only urls, account names and seeded data, and is committed.

### D006 - 2026-08-12 - Which optional skills a new project starts with is an app preference (userData/preferen...

Which optional skills a new project starts with is an app preference (userData/preferences.json), never harness state - the harness has to keep working with no window open.

### D007 - 2026-08-15 - The dashboard's Needs-you box scrolls within a capped height instead of growing with it...

The dashboard's Needs-you box scrolls within a capped height instead of growing with its list - the review queue must not push Review sessions and Projects off screen.

### D008 - 2026-08-15 - In-review tickets are approvable inside the project too: the board's In review cards ca...

In-review tickets are approvable inside the project too: the board's In review cards carry Approve, and the project header points at them. The dashboard box stays the cross-project view; the board is the in-project home (per 2026-08-12, Artifacts still holds none of this).

### D009 - 2026-08-15 - Mouse-wheel input in the Herder dock reaches the focused terminal application so Claude...

Mouse-wheel input in the Herder dock reaches the focused terminal application so Claude Code can show earlier conversation messages; xterm's own scrollback remains disabled to avoid stale TUI redraw frames.

### D010 - 2026-08-15 - All agent output is ASD-STE100 Simplified Technical English - short sentences, active v...

All agent output is ASD-STE100 Simplified Technical English - short sentences, active voice, one instruction per sentence. In the template and in every live agreement.

### D011 - 2026-08-15 - A pasted credential never goes into a file and never gets echoed back

A pasted credential never goes into a file and never gets echoed back. The rule stands on its own, with or without any credential tool.

### D012 - 2026-08-15 - The keep-going hook holds only sessions that took work (real tool calls running next/ti...

The keep-going hook holds only sessions that took work (real tool calls running next/ticket move, never prose), stays quiet during background tasks and after `factory pause`, and its budget sits below Claude Code's hard cap of 8. Decided from the GSD/nonstop/goal research: intent is declared, never inferred from text.

### D013 - 2026-08-17 - The stop-and-ask review gates are a per-project switch, not fixed agreement text

The stop-and-ask review gates are a per-project switch, not fixed agreement text. They live in the `review-gates` skill (`optional: true`, `default: on`): every new project starts with them, and `factory skills disable review-gates` removes the paragraph so agents push, deploy, and decide without asking. The keep-going hook drops its gates line when the skill is off. Live projects were migrated in place; the installed app's embedded harness gets this at the next repackage.

### D014 - 2026-08-17 - In-review does not wait for the user

In-review does not wait for the user. The agent verifies its own board - blind verification plus browser-qa - and moves green tickets to done itself. A ticket parks for the user only at a review gate, so with review-gates off nothing waits on the user at all; the keep-going hook pushes in-review work instead of holding.

### D015 - 2026-08-19 - An unchecked skill is unmentionable

An unchecked skill is unmentionable. Scaffolded files (credentials.md, memory.md, AGENTS.md body) carry no words that belong to an optional skill: a skill's own words live inside the skill and its region section. A test sweeps every file a new project gets and fails on a word that belongs to a skill nobody ticked.

### D016 - 2026-08-19 - unslop is a harness skill (optional, off by default), ported from pstack with its patte...

unslop is a harness skill (optional, off by default), ported from pstack with its pattern checklist intact and scoped to deliverable copy - agent reports stay STE.

### D017 - 2026-08-19 - Opening a project whose vendored harness is older than the app's asks at the door - upd...

Opening a project whose vendored harness is older than the app's asks at the door - update before the session, or continue as is - once per app run, gating the dock so an update lands before the session process starts.
