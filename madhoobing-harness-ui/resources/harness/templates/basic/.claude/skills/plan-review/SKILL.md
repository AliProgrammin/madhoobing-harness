---
name: plan-review
description: Show a plan, an explanation or an architecture diagram in one Plannotator review that the user can annotate. Use it at the end of grilling, as the one approval. Before the handoff, use it for an answer that a page explains better than text. After the handoff, the user is not there to read a page.
menu: showing the plan as a page the user can annotate, before you build
order: 2
harness: true
---

# Plan review

Before you build, the user sees the plan and marks it. A page with one clear picture is a good
review surface. Prose in a terminal is not.

**The standard:** the reader understands the page in about 10 seconds. Use big pictures and few
words. A long table of text fails this standard, so cut it or draw it.

A UI design goes to the `design-mock` skill, not here.

## 1. Decide it is worth a page

Worth a page, before the handoff: a plan, options with real trade-offs, how something works, an
architecture, a before-and-after. After the handoff nobody reads a page: record the decision
with `./factory ticket wait` and continue.

Not worth a page: a one-line answer, a yes or no question, a single command.

One stop, not two. When the `grill` skill ends with this review and the user's go, that is the
one approval. Do not show a second plan for the same work. Do not ask for approval in the chat
before the page is open. Open the page with the command of step 3, not with Plannotator directly.

**Done when:** you can say which question the page answers.

## 2. Make the pages by content

Write each page into `.factory/plans/`. One review can hold several pages.

| The content | The page |
|---|---|
| A plan | A short markdown file. This is the default. |
| How something works | A visual page from the `visual-explainer` skill. |
| A system, cloud or network architecture | A diagram with real provider icons, as an SVG in the page. |

**A plan.** Put the decision first, then the steps, then each open question with your
recommendation. Keep it to one screen.

**How something works.** When your runtime lists the `visual-explainer` skill, use it and tell the
user that you used it. It writes one HTML page of figures. Without that skill, write the
markdown plan and tell the user that the skill is not installed.

**An architecture.** Read `architecture-diagrams/SKILL.md` in this folder, then write a diagram
script and render it:

```
python3 .claude/skills/plan-review/architecture-diagrams/scripts/generate.py .factory/plans/<name>.py --outformat svg --output-dir .factory/plans
```

The first run makes a Python environment at `.factory/state/architecture-diagrams/.venv`. Git
ignores it, and nothing is installed globally. Put the SVG in the page: `![<what it shows>](<name>.svg)`
in markdown, or `<img src="<name>.svg">` in HTML. The icons are inside the SVG file.

Exit code 3 means Graphviz (`dot`) is missing. Tell the user the command `brew install graphviz`.
Do not install it yourself. Then draw the flow with the `visual-explainer` skill.

Show, do not describe. For an existing UI, add a screenshot.

**Done when:** a person who was not in the conversation can act on each page in 10 seconds.

## 3. Open one review with every page

```
node .claude/skills/plan-review/review.mjs --title "<title>" .factory/plans/<page> [<more pages>]
```

This is one Plannotator session for the full review, at one address. Never open one session
for each page: the user wants one address, and a second session gets forgotten.

The command runs `plannotator annotate <pages> --gate --json` with these rules:

- `PLANNOTATOR_PORT` is in the range 4390 to 4399. Each review takes the next free port after
  the port of the last review, in any project. One file for the user records it:
  `/tmp/factory-review-port-<uid>`. So an old tab that
  connects again does not block the new review.
- `PLANNOTATOR_SHARE=disabled`, so the pages stay on this machine.
- No Inbox, no plugin, no hook. The server runs only during the review.
- No browser window. The address goes to `.factory/state/browser.url`, as the `browser-qa` skill
  says.
- While the review is open, `.factory/state/review.json` holds its address, title and pages. A
  page that closes does not end the review: it stays open at the same address.

In your reply, give the address and the file path of each page. When the user asks where the
plan is, give them again from `review.json`. Do not open a second review while one is open.

The command waits until the user answers. How to run it:

- **Claude Code:** run it as a background job with a timeout of 30 minutes. The answer of the
  user ends the job. A timeout stops the server, so run the command again.
- **Codex:** run it in the foreground and wait for it. Codex cannot wake for a background job.

Exit code 3 means the `plannotator` binary is missing. The harness installs nothing. Give the
user this command and the file path of each page, and wait for the answer in the conversation:

```
curl -fsSL https://plannotator.ai/install.sh | bash -s -- --minimal
```

**Done when:** the command runs and your reply names the address and each page.

## 4. Read the result

The command prints one JSON object. Read its `decision`:

- `approved` - go. The review is closed. Close its question with
  `./factory ask --answer <n> "approved"`.
- `annotated` - `feedback` holds the comments as markdown. Apply each comment to the pages.
  Then run the same command again with the same pages, and tell the user what changed.

- `dismissed` - the user closed the page at once, with no answer. Do not build. Give the file
  path of each page and ask one time in the chat: approve, or comment.

Repeat until the decision is `approved`. Approval in the chat is approval also.

**Done when:** the decision is `approved`.

## 5. Build

Build from the tickets. The `grill` skill wrote them before the review. If none exist, write
them now. The pages were the conversation. The tickets are the record.

**Done when:** the tickets are written.
