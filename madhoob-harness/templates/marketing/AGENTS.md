## Marketing work

This project supports the full marketing function. It starts without company facts.
Read `.claude/skills/marketing-setup/SKILL.md` for first setup. Read
`.claude/skills/marketing-work/SKILL.md` to route each later request.

The template composes the shared factory rules with these marketing rules. Keep one board
under `.factory/`. Do not replace the factory CLI with a production tool.

Company facts belong in `.agents/product-marketing.md`. Decisions and their reasons belong
in `.factory/memory.md`. Keep approved brand assets in `brand/`, business plans in `plans/`,
and campaign source and exports in `campaigns/<name>/`. Create folders as the work needs them.
Update the context and memory together when a decision changes a company fact.

## Agree, execute, check

Use `grilling` to read available material, research open facts, and ask only what is missing.
Agree the objective, audience, deliverable, limits, and evidence in chat. Save the agreed brief
with the ticket. No review service or account is required. Show local previews for visual work.
After agreement, say: `Grilling done. Moving to implementing.` Then finish the agreed work.

Use the factory ticket states and `verify`. The `verify` skill has the method and the limit of
two proof-fix rounds. A required outcome that still fails is reported as incomplete.
A check must name the command or review, the result, and the evidence. A file export proves delivery, not campaign performance.
Record unavailable results as unknown. Never invent spend, reach, revenue, sources, or approval.

## Apply skills to this company

The installed marketing skills are a library. Read only the skills and references needed for
the active task. Upstream business examples and software growth formulas are examples, not
company facts or mandatory targets. Use the actual business model, currency, markets, languages,
available budget, and measures. An offline or public-service goal does not require a software funnel.

Keep every plan and progress record inside this project. An upstream instruction to use a home
folder, a hosted tracker, or another board does not replace the agreed paths and factory board.
Upstream tool support lives in `.claude/tools/`. Resolve examples that name `tools/` against
`.claude/`, or use `.claude/tools/` from the project root. Check each client before execution.
Research first and batch missing questions during grilling. Do not repeat questions that the
confirmed company context already answers.

Use simple English for board reports and instructions. Audience-facing marketing copy follows
the approved brand voice and language, including Arabic and other scripts.
Do not force the internal writing style onto campaign copy.

## Access and external actions

Read `.claude/skills/marketing-operations/references/tool-onboarding.md` when a task needs a tool.
No service login is required for setup, planning, or local drafts. Check the selected integration
before promising connected execution. A missing connection blocks only the tasks that need it.

The brief must name external actions and limits: account, audience, channel, dates,
approved spend, and stop conditions. An account connection does not authorize publishing,
messages, purchases, supplier commitments, or changes to a live campaign. Existing explicit
authorization remains valid within those limits. "Questions and defaults" says when a new
dependency is a `factory ticket wait`.

Keep API keys, tokens, cookies, and customer records out of instructions, tickets, and reports.
Use the provider's login flow or runtime secret mechanism. A secret the user pastes goes only to
`.factory/credentials.md`, on the user's word, as "Decision tracking" says. Record the provider,
connection method, access result, and cost units without secret values.

## Marketing evidence

Use `.claude/skills/marketing-operations/SKILL.md` for budgets, suppliers, offline activity,
events, sponsorships, public relations, and internal communications.
Use its production reference for an optional generated scene with coded copy and approved marks.
That method is one production option. It does not define every marketing deliverable.

<!-- factory:skills -->
<!-- /factory:skills -->
