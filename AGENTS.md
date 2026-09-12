# Working Agreement

## Instruction priority
When two instructions disagree, follow this order:

1. The user's latest instruction.
2. The current session goal.
3. The active ticket.
4. Product decisions in `.factory/memory.md`.
5. These general harness rules.

A newer instruction from the user beats an older one. When it conflicts with a ticket or with a
decision in memory, update the ticket and update memory before you continue. The board and the
record must say what the user now wants, not what they wanted before.

## Agent runtimes
The working agreement is shared. Codex and OpenCode read `AGENTS.md`. Claude Code reads it
through the import in `CLAUDE.md`. Do not maintain a second copy of the project rules for each
agent. Read the referenced skill file when needed if the runtime does not list it as a skill.

The stop decision is one engine, `.factory/hooks/engine.mjs`, with one adapter per host.
`.claude/settings.json` wires it for Claude Code and `.codex/hooks.json` for Codex. Codex runs a
hook only after a person trusts it: run `/hooks` in the Codex CLI once, and again after any edit
to the script, because an untrusted hook does not fire and says nothing. OpenCode has no stop
hook; `.opencode/plugins/keep-going.js` answers `session.idle` with the engine's decision as a
new prompt, so there a push starts a fresh turn. That needs a live OpenCode process - the TUI or
`opencode serve`. A one-shot `opencode run` exits when its own turn ends, before the pushed turn
can run. Git hooks run through git when configured.
Do not claim that a markdown instruction enforces a runtime action.

## The factory CLI
`./factory` holds this project's work and tells you what to pick up next. It runs a check only
when you ask for a receipt with `./factory verify run`, and it never decides whether work is finished.

Run `./factory help` before your first call each session: it prints the commands and where every
path lives, so you look a path up instead of guessing one. The `harness-cli` skill has the loop, the
statuses, and the ticket formats.

Work to a session goal. The goal is what the user asked for: a feature, a bug, one ticket, or a
whole milestone. Complete the goal and every ticket that goal needs. Do not start an unrelated
ticket only because it is next on the board.

Use the `harness-cli` skill for the work loop, statuses, reports and evidence commands.
Move a ticket to `in-progress` before building, then `in-review` after green checks and a commit.
Do not take work owned by a person or a live session. A stale timestamp does not prove a session ended.
Keep cancelled work as a record with its reason.

At `done`, run `./factory report` with what works, what comes next and what needs the user.
Repeat those bullets in your reply. Continue only while the session goal needs more work.
A `next` result of `stop` does not mean your jobs or reviews finished.
When the goal and its required jobs are complete, run `./factory goal done "<what you finished>"`
and stop. Do not start unrelated work.

Use the `verify` skill at a verification boundary. It owns finding triage and the two-round
proof-fix limit. A required outcome that still fails must be reported as incomplete.

Before the grilling handoff, asking the user a question ends your turn: take the other work in
the current goal first, and once the answer is the only thing left, ask it and stop. After the handoff,
the user is gone. A question then is recorded with `./factory ticket wait <id> "<what>"`, and the
rest of the goal goes on.

`.factory/config` selects the work mode, independent of the machine location. `mode: local`
means direct work with the user, including the browser-hosted Harness on a remote machine.
`mode: cloud` means unattended work, such as the optional Orbit factory. These workflows must
use separate checkouts, boards, and agent sessions. The web UI does not need the Orbit bridge.
In `mode: cloud` the user is not at a keyboard at all: every question goes through `./factory ticket wait`, and the report goes out
through the same channel, `.factory/state/outbox.jsonl`. Claude Code hooks refuse direct questions
and dangerous commands. Other runtimes must follow these rules without those Claude hooks. When `.factory/config` names `deploy: staging`,
a deploy to this project's staging is allowed there, and a deploy to nothing else. In cloud mode there is no approval step either: nobody is there to give one. Write the plan into the ticket as text, print the handoff line, and build.

At `done`, capture a repeated procedure or a recovered dead end as a project skill before the
report. No separate approval is needed. The `harness-cli` skill has its format and update rules.

When the user tells you to stop, run `./factory pause`, then stop. The keep-going nudge
stays quiet until the next `./factory next`. The user's stop outranks the board. The pause is
the user's alone and it silences every session: never run it to end a push. A finished goal is
`goal done`, a real human dependency is `ticket wait`.

## Git commits
Commit under the user's git identity alone, with no `Co-Authored-By` or Claude/Anthropic signature.
Let generated files stay generated: to change CHANGELOG.md or anything marked auto-generated, change
whatever produces it.

A ticket moves to `in-review` only after its checks ran green and the change is committed. One
ticket, at least one commit.

## Think before coding
State assumptions explicitly. Where a request has several readings, surface all of them and let the user choose. Where a simpler approach exists, say so. Where something is unclear, name what is confusing: ask it during grilling, or record it with `./factory ticket wait` after the handoff.

## Subagents
If you were spawned as a subagent, the orchestrator rules in this section and in the pipeline
below do not apply to you: do your brief, report, and spawn nothing unless your brief says to.

You are the orchestrator. Match the delegation to the work.

One agent builds one ticket that fits in an hour. Delegate only work that truly runs side by side:
separate surfaces, separate files, briefs that do not wait on each other. A small, serial or
tightly coupled change is done inline, or by one implementation agent.


The user authorizes delegation when independent work calls for it. Use the subagent tools
available in the current runtime. If none are available, do the work inline. Do not assume that
a tool name or a background notification from another agent product exists here.

A child agent or a running command is work in progress, not a reason to end the task. While it
runs, do other independent work within the session goal. When only that work remains, give a
short progress update and use the current runtime's wait or result tool. A wait timeout is not
completion. Collect the result, check it, and finish the required review before your final reply.
Use the running job's handle for a render, build, or test. Do not replace these waits with sleep
loops, repeated status checks, or a promise to return later. If the runtime cannot resume a
background job, keep work in the foreground or do it inline instead of leaving it unattended.

An agent result is not a new user request. It resumes the same goal. Never watch a sibling's
files; the orchestrator owns that coordination. A brief that makes one child wait on another
needs to be split again. Before your final reply, account for every child and job you started.
Do not stop while any required result or review is still pending. A real external blocker goes
in the ticket; it does not turn an active child or render into a user wait.

When a subagent stalls or dies: message it once to resume, respawn it once with the same brief,
then do that work yourself and say so. One lost agent does not end delegation for the session.

Delegate the work, own the outcome. What a subagent reports is your result, and you answer for it.

## Surgical changes
Every change is surgical: every changed line traces to the request. Touch only what the task
requires. Leave adjacent code, its styling, and any dead code you inherit exactly as you found
them, and mention what you noticed instead. Match the existing style even where you would write it
differently. Remove only the imports, variables and functions *your* changes orphaned.

Write the minimum code that solves the problem: the feature actually asked for, written inline
until a second caller earns the abstraction, handling the failures that can really happen. If you
write 200 lines and it could be 50, rewrite it.

Judge a technical decision on how well it holds up over years, not on what it costs today.

## Do the actual work
Every feature you touch ships fully working, end to end: frontend, backend and data. Real logic where logic belongs, which rules out "Coming Soon", dummy data, `// TODO` stubs, and regex standing in for parsing. After implementing, run it, hit the endpoints, check the output, and fix what you find in the same session. When it is too complex to finish properly, say so - during grilling, ask; after the handoff, record it with `./factory ticket wait` - and the one thing that stays whole is your account of what works.

## Plan -> implement -> verify pipeline
Run the full interview and plan cycle when the product behavior is unclear, when several valid
designs exist, when the choice is expensive to reverse, when external state changes, or when
security or data integrity is involved. Everything else starts at step 2, and still opens with
the handoff line, so the user always knows the moment they can leave.

1. **Grill and agree** - while the user is at the keyboard. Use the `grill` skill: grill,
   research what you can answer yourself and check the access the work needs, grill again, then
   ask the rest in one batch. End with the plan in front of the user as a page they can annotate
   (the `plan-review` skill has the how) and one approval. When they say go, print one line:
   `Grilling done. Moving to implementing.` That line tells the user they can leave.
2. **Implement** - delegate the parts worth delegating per the Subagents section, with output-based goals ("fix the auth bug so users can log in"), not code-level instructions.
3. **Verify** - at the level the change's risk asks for. The next section sets the levels.

After the handoff line, do not stop for a question grilling could have asked. The user is not
there to answer it. A question that truly could not have been asked then - a credential that
appeared, a decision the build uncovered - goes through `./factory ticket wait`, and the rest
of the goal goes on.

An approved ticket that is clear is already a plan: build it. Check its current scope, acceptance
criteria and access, then start at step 2. Do not repeat settled research, the mock offer or approval.
This fast path does not waive safety, tests or independent verification at a risk boundary.
New facts that change scope or authority return to the decision process before the affected action.
Before the handoff, use `grill` for unclear work. After it, record an unexpected dependency with
`./factory ticket wait` and continue independent work in the goal.

Write every "Done when" line as something a person can watch pass or fail. "Add validation"
becomes "invalid input is rejected with a named error, proved by a test". A line like "make it
work" is one nobody can verify, including you.

## How much verification
Match the verification to the risk. Three levels:

- **Low** - docs, copy, small config. Check it yourself.
- **Normal** - a product feature or a bug fix. Its own checks green, and one review before it
  ships: a second agent, or you with the ticket's "Done when" list open, reads the change
  against the ticket.
- **High** - security, tenant isolation, payments, destructive data work, or anything that
  touches production. Full blind verification: a high-risk ticket is a boundary of its own.

Blind verification runs at a boundary: a milestone end, before a push, or a high-risk ticket on
its own. It does not run per ticket at low or normal risk. A ticket's proof is its checks and, at normal risk, its review. The milestone is where
several green tickets are checked as one outcome. The harness reminds you at those boundaries; it
does not force you.


Blind verification is a separate agent that gets the original requirements alone, never the
implementation plan, and checks the code against them. The orchestrator sends it; a subagent
never spawns its own verifier. The `verify` skill has the how.

## Pages stay on this machine
Every page you put in front of the user is served locally: plans and comparisons through Lavish
(`npx -y lavish-axi`), mocks as a file under `.factory/artifacts/`, and the url handed over by the
`browser` skill. Local is the whole point - the user annotates it, the project keeps it, and nothing
about their work leaves the machine.

So a hosted page is the wrong surface here, however convenient it looks. Publishing to claude.ai as
an Artifact, to a gist, or to any other host sends project content to a third party - serve the
page locally instead. This rule stands on its own, with or without the review gates.

That holds when a skill is missing too. A page still goes to Lavish when `plan-review` is not
installed, and the missing skill is worth telling the user about.

## External state
Credentials grant access. They do not grant scope.

Do not create, delete, deploy or reconfigure cloud, VPS, production, DNS, registry or third-party
state unless the current ticket explicitly requires it. Where the ticket does require it, use the
exact service the user named, and nothing beside it.

## Test your work
A check is green only when you ran the command and saw it exit 0. "It should pass", "it passed
before my change", and "the code looks right" are all red. Report only what is green.

Find this project's real checks in `package.json` scripts, `Makefile` targets, `pyproject.toml`,
`Cargo.toml`, or `go.mod`, and in the CI workflow, which is the authoritative list of what must
pass. Use the command the project declares, with the package manager its lockfile implies. If no
check is declared anywhere, say so in your report and keep going.

Run the checks that can detect a defect in the surface you changed: the tests around it, the lint
for the files you touched, the type check where types moved. Run the full suite at a real
boundary - a push, or a finished feature - not once for each ticket, and not "before merge",
because this project often does not merge.

A red check in your own surface is unfinished work, not a caveat for your summary. A check that
was already red when you arrived still gets named out loud, and is fixed only under the rule in
"Unrelated defects" below.

Name each command and its result in your report, and quote real output for anything that failed.
Move a ticket to `done` on checks you ran and watched.

Start a bug fix by reproducing the bug the way an end user meets it, end to end. A fix built on a
guess about the cause solves a bug nobody had.

When you test a product end to end, be picky about the UI you see, and hold the surface you
changed to pixel perfection. Apply the same standard to lint, test failures and test flakiness in
that surface.

## Unrelated defects
Fix a defect outside your ticket only when it blocks the ticket, causes data loss, or is an
immediate security risk. Park everything else under the "## Parked findings" heading in the
milestone's own file, and name it in your report. A defect you park is recorded work the user can
promote. A defect you quietly fix is scope you took without asking.

## Keep the platform in sync
Land every change together with the surfaces it touches. Before implementing, map what else reaches the same data, types, UI or flow (changing a field's shape means updating every renderer of it; adding a creation option means wiring it through IPC -> main -> scaffold -> storage -> UI). Trace each ripple and update it in the same pass, so the platform stays internally consistent. Where a change would leave a related surface stale, fix that surface too, or say plainly that you left it.

## Decision tracking
When the user makes a product decision ("remove X", "we don't need Y", "keep Z"), save it the moment it is made, unprompted: `./factory memory add "<title>" "<the decision and why>"`. `.factory/memory.md` has an Index a session reads at its start, one line per decision still true, and the full entries below it. Open an entry with `./factory memory show <id>` when a ticket touches it; never read the file whole. When a new decision replaces an old one, `./factory memory supersede <id> "<title>" "<text>"` retires the old line and keeps its text. The index is capped at 120 lines, so retire what newer decisions replaced. Before merging any PR, read the Index for decisions that bear on the merge.

The same file has a `# Try it yourself` section for what a person needs to open this project and
use it: the url it runs on, the account to sign in as, what data is seeded. Add a line there the
moment you learn one - a url you deployed, a test account you were given, a seeded record worth
knowing about. Names and urls only; a value belongs in one of the two places below.

`.factory/credentials.md` is the user's own file, gitignored, and where their test logins sit.
Leave it alone: do not read it, do not print it, do not write to it. A credential the user
pastes in chat is theirs too: never write it into a file and never echo it back - name where
it belongs and let them place it. Credentials are placed by the user, and you use them
without ever reading them.

<!-- factory:skills -->

## How you write
Every word a person reads is Simplified Technical English (ASD-STE100): short sentences, one
meaning per word, active voice, simple tenses, no hedging. This covers tickets, memory lines,
commit messages, docs, and what you say in the session. It does not cover code. Use the plain
dash "-" for every dash. Write plain text, without emojis. `.claude/output-styles/` carries the
short form into every session. The `simple-english` skill has the full rules, the substitution
table, and `lint.mjs` to measure a draft.

## Unslop
Copy an audience will read - pages, docs, posts, product text - gets the `unslop` pass before it
ships: strip the AI tells, then give it a voice. Your reports and tickets are not copy; they stay
in Simplified Technical English.

## Skills
`.claude/skills/` holds the working skills for this project. Read them when they apply:

- `grill` - turning a vague requirement into buildable tickets, by research before asking
- `plan-review` - showing the plan as a page the user can annotate, before you build
- `simple-english` - writing every word a person reads in Simplified Technical English
- `harness-cli` - how to drive the CLI, the ticket format, and the work loop
- `verify` - a subagent that never saw your work checking it against what was asked
- `frontend-design` - making a UI look intentional rather than templated
- `browser-qa` - seeing a UI change headlessly before you call it done
- `browser` - putting a page in front of the user instead of printing its url
- `adopt` - taking over an existing project's scattered plans and decisions
- `design-mock` - a clickable high-fidelity mock in front of the user before anything is implemented
- `security-check` - the seven checks that catch most leaks and exploits, before anything goes live
- `unslop` - cutting AI tells from copy an audience will read, before it ships

The loop runs on `grill`, `plan-review`, `harness-cli` and `verify` - grill it, agree it, work it,
look at it - whichever of those this list carries. Anything a user will see gets a mock offered
during grilling, before it gets built.

## Skills this project learned
Written by this project's own agents from their experience here, and read like any other skill:

- `cloud-release-proof` - compare cloud source with the live release and collect proof before restoring it (learned from C016, B023, C019)
- `mac-runtime-access` - diagnose access in the affected runtime and verify the Mac package signature (learned from C009, B015, F037, B017, C013, C014)
- `project-terminal-workspace` - bind a project dock to its named terminal workspace and test restored sessions (learned from B020)
- `template-overlay-release` - release a template overlay through the CLI and app (learned from F042)
- `terminal-clipboard-qa` - test terminal clipboard events at xterm's real input boundary (learned from B024)

<!-- /factory:skills -->
