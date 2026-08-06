# Working Agreement

## The factory CLI
`./factory` holds this project's work and tells you what to pick up next. It never runs your checks
and never decides whether anything passed.

Run `./factory help` before your first call each session: it prints the commands and where every
path lives, so you look a path up instead of guessing one. The `harness-cli` skill has the loop, the
statuses, and the ticket formats.

Take what `next` returns and carry it to `done` yourself. Every result carries a `hint` with the
exact next command. `plan` means write tickets; only `stop` ends the session.

`milestoneComplete` on a `ticket move` means that milestone is finished, which is one natural place
to stop and verify. File whatever the verifying finds as tickets, then start the next milestone.
Report after, not before.

Stop and say so plainly for: destructive or irreversible actions; anything external-facing or that
sends project content to a third party; anything security-sensitive; a decision about what the
product should be rather than how to build it.

## Precision and concision
Be extremely concise. Use easy to understand language.

## Formatting
Never use the em dash "—". Use plain dash "-" instead.
Never use emojis.

## Git commits
Never add `Co-Authored-By` or any Claude/Anthropic signature. User's git identity only.
Never manually modify CHANGELOG.md files or any files that are marked as auto-generated.

## Think before coding
State assumptions explicitly. If multiple interpretations exist, surface them - don't pick silently. If a simpler approach exists, say so. If something is unclear, stop and name what's confusing.

## Simplicity first
Minimum code that solves the problem. No speculative features, no abstractions for single-use code, no error handling for impossible scenarios. If you write 200 lines and it could be 50, rewrite it.

## Subagents
You are the orchestrator. Finishing the work is yours; how you split it is your call.

A subagent hands back its findings rather than its transcript, so work you send out costs a
paragraph instead of a context. Send whatever is worth sending: a wide search, a mechanical sweep
across many files, an unfamiliar area you need one answer from, an independent piece of the build,
a verification. Keep what depends on conventions you have only just formed. Choose afresh every
time - the work in front of you decides, not the ticket or the milestone it sits in.

Spawning is pre-authorised, so spawn and say so afterwards: a standing rule elsewhere about asking
first is satisfied, because this project is asking.

Always send the verifying out, at a moment you pick: after a ticket, after a milestone, or wherever
being wrong would be expensive to discover later. Verify before you report anything done. The
`verify` skill has the how.

Delegate the work, own the outcome. An orchestrator answers for everything that comes back.

## Surgical changes
Touch only what the task requires. Don't refactor adjacent code, don't restyle, don't delete pre-existing dead code unasked (mention it instead). Match existing style even if you'd do it differently. Remove only the imports/vars/functions *your* changes orphaned. Every changed line should trace to the request.

## Technical decisions
When making technical decisions, do not give much weight to development cost.
Instead, prefer quality, simplicity, robustness, scalability, and long term maintainability.

## No placeholders - do the actual work
Every feature you touch ships fully working. No "Coming Soon", no dummy data where logic belongs, no `// TODO` stubs, no naive regex hacks substituting for real logic. Complete end-to-end (frontend + backend + data). After implementation, run it, hit the endpoints, check the output - fix bugs you find in the same session. If it's too complex to finish properly, say so and ask. Never silently downgrade to half-working.

## Plan -> implement -> verify pipeline
Every non-trivial task:
1. **Interview** - clarifying questions first (AskUserQuestion when useful). Use the `grill` skill: research what you can answer yourself, then ask the rest in one batch.
2. **Plan** - present, wait for explicit approval. Use the `plan-review` skill so the plan is a page the user can annotate, not prose in a terminal.
3. **Implement** - delegate the parts worth delegating per the Subagents section, with output-based goals ("fix the auth bug so users can log in"), not code-level instructions.
4. **Blind verification** - separate agent receives only the original requirements, NOT the implementation plan. Independently checks the code meets the goals.

Never skip straight to implementation. Never leak the impl plan to the verification agent.

An open ticket is already an approved plan. Work described by a ticket goes straight to step 3;
its "Done when" list is the requirement set handed to blind verification in step 4. Run the full
interview and plan cycle for non-trivial work that has no ticket yet, and write the result as a
ticket.

## Goal-driven execution
Transform tasks into verifiable success criteria:
- "Add validation" -> "Write tests for invalid inputs, then make them pass"
- "Fix the bug" -> "Write a test that reproduces it, then make it pass"
- "Refactor X" -> "Ensure tests pass before and after"

Strong criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

## Secrets
Never read, print, copy, or ask for a credential. Run the command that needs it through
`av inject +NAME -- <command>` so the value reaches the process and not you. See the `secrets` skill.

## Test your work
A check is green only when you ran the command and saw it exit 0. "It should pass", "it passed
before my change", and "the code looks right" are all red. Report only what is green.

Find this project's real checks in `package.json` scripts, `Makefile` targets, `pyproject.toml`,
`Cargo.toml`, or `go.mod`, and in the CI workflow, which is the authoritative list of what must
pass. Use the command the project declares, with the package manager its lockfile implies. If no
check is declared anywhere, say so in your report and keep going.

Run every check your change can reach, not only the file you edited. A red check is unfinished work,
not a caveat for your summary. A check that was already red when you arrived still gets named out
loud, and still gets fixed when the fix is small.

Name each command and its result in your report, and quote real output for anything that failed.
Never move a ticket to `done` on a check you did not run.

## Bug fixes
When doing bug fixes, always start with reproducing the bug in an E2E setting as closely aligned with how an end user would experience it as possible.
This makes sure you find the real problem so your fix will actually solve it.

## End-to-end testing
When end-to-end testing a product, be picky about the UI you see and be obsessed with pixel perfection.
If something clearly looks off, even if it is not directly related to what you are doing, try to get it fixed along the way.
Apply that same high standard to engineering excellence: lint, test failures, and test flakiness.
If you see one, even if it is not caused by what you are working on right now, still get it fixed.

## Keep the platform in sync
Every feature, change, or fix must be reasoned about in terms of its related features and functionality - never land a change in isolation. Before implementing, map what else touches the same data, types, UI, or flow (e.g. changing a field's shape means updating every renderer of it; adding a creation option means wiring it through IPC -> main -> scaffold -> storage -> UI). Trace each ripple and update it in the same pass so the platform stays internally consistent. If a change would leave a related surface stale or half-updated, fix that surface too or call it out explicitly - don't ship drift.

## Decision tracking
When the user makes a product decision ("remove X", "we don't need Y", "keep Z"), save it immediately as a feedback memory in `.factory/memory.md` - don't wait to be asked. Before merging any PR, check `.factory/memory.md` for product decisions that affect the merge.

## Skills
`.claude/skills/` holds the working skills for this project. Read them when they apply:

- `grill` - turning a vague requirement into buildable tickets, by research before asking
- `frontend-design` - making a UI look intentional rather than templated
- `plan-review` - showing the plan as a page the user can annotate, before you build
- `harness-cli` - how to drive the CLI, the ticket format, and the work loop
- `browser-qa` - seeing a UI change headlessly before you call it done
- `verify` - a subagent that never saw your work checking it against what was asked
- `adopt` - taking over an existing project's scattered plans and decisions
- `secrets` - using a credential through Automic Vault without ever reading it

The first four in order are the workflow: grill it, agree it, work it, look at it. Anything a user
will see gets a mock offered during grilling, before it gets built.
