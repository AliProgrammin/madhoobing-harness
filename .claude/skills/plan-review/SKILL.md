---
name: plan-review
description: Show a plan, an explanation or an architecture diagram in one built-in Harness review page that the user can annotate. Use it at the end of grilling, as the one approval. Before the handoff, use it for an answer that a page explains better than text. After the handoff, the user is not there to read a page.
menu: showing the plan as a page the user can annotate, before you build
order: 2
harness: true
---

# Plan review

Before you build, the user sees the plan and marks it. A page with one clear picture beats prose in
a terminal.

**The standard:** the reader understands the page in about 10 seconds. Use big pictures and few
words. Cut or draw any long table of text.

A UI design goes to the `design-mock` skill, not here.

## 1. Decide it is worth a page

Worth a page before the handoff: a plan, options with real trade-offs, how something works, an
architecture, or a before-and-after. After the handoff nobody reads a page: record the decision
with `./factory ticket wait` and continue.

One stop, not two. When `grill` ends with this review and the user's go, that is the one approval.
Do not ask for approval in the chat before the page is open. Open the page with `./factory review`,
not with Plannotator directly.

## 2. Make the pages by content

Write each page into `.factory/plans/`. One review can hold several pages.

| Content | Page |
|---|---|
| A plan | A short markdown file with ` ```mermaid ` / ` ```dot ` diagrams and `:::question` cards. |
| How something works | A visual page from `visual-explainer` (or concise markdown if absent). |
| Cloud or system architecture | A ` ```mermaid ` / ` ```graphviz ` block, or a provider-icon SVG via `./factory diagram` (`![...](name.svg)`). |

**Decisions in markdown:** use Plannotator `:::question` blocks (radio choices, `(Recommended)` badge,
and built-in "Other..." write-in):

```markdown
:::question
Which billing provider should we use?
- [ ] **Stripe** - Built-in webhooks (Recommended)
- [ ] **Paddle** - Merchant of record
:::
```

**Diagrams:** embed ` ```mermaid ` or ` ```graphviz ` (`dot`) directly (Plannotator renders them with zoom and annotations), or render provider-icon SVGs via `./factory diagram`:

```
./factory diagram .factory/plans/<name>.py --format svg
./factory diagram .factory/plans/<name>.mmd
```

For `.py` scripts (see `architecture-diagrams/SKILL.md`), the first run creates a project-local
venv at `.factory/state/architecture-diagrams/.venv` (gitignored) and embeds provider icons into
the SVG. Exit code 3 means Graphviz (`dot`) is missing: tell the user `brew install graphviz` and
fall back to Mermaid or `visual-explainer`.

## 3. Open one review with every page

```
./factory review .factory/plans/<plan>.md [<more pages>] --title "<title>"
```

(`node .claude/skills/plan-review/review.mjs --title "<title>" <pages>` delegates to the same
command. Uses your forked `plannotator` binary when installed; falls back to the built-in viewer if absent.)

How `./factory review` runs:

- Serves locally on a free port in 4390 to 4399, rotating via `/tmp/factory-review-port-<uid>`.
- Stays strictly on localhost (`127.0.0.1`): `PLANNOTATOR_SHARE=disabled`, `PLANNOTATOR_NO_DISMISS=1`, no Inbox, no plugin, no hook.
- Writes the address to `.factory/state/browser.url` (unless `--no-open`) and live state to `.factory/state/review.json`.
- Watches `.factory/plans/<plan>.review.json` every 400ms so approvals from the Harness App Review tab resolve immediately. Auto-closes the tab and exits on submit.

In your reply, give the address and the file path of each page. When the user asks where the plan
is, read `.factory/state/review.json`. Do not open a second review while one is open.

How to run it:

- **Claude Code:** run in the background with a 30-minute timeout. The user's answer ends the job.
- **Codex:** run in the foreground and wait for it.

## 4. Read the result and build

The command writes `.factory/plans/<plan>.review.json` and prints the JSON object to stdout:

- `approved` - go. Close its question with `./factory ask --answer <n> "approved"`, then build from
  the tickets.
- `annotated` - `choices`, `comments`, and `feedback` hold the user's selections and inline notes.
  Apply each change to the plan, then run `./factory review` again on the same pages.

Approval in the chat is approval also. Repeat until the decision is `approved`.
