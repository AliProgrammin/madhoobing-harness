# Madhoobing Harness - audit against the AI Engineer literature

Historical report. The 2026-09-05 audit in `harness-plan-2026-09-05.md` supersedes its claims about
recovery after a killed session and the causes of timing differences. Durable notes do not prove
safe takeover. The observed timing figures do not establish causation. Recheck recommendations
against current code and decisions before implementing them.

Date: 2026-09-02. Scope: read-only audit of `/Users/alihussain/Documents/Projects/Madhoobing-harness`
against what recognised practitioners in the AI Engineer community say about agent harnesses.
Nothing in the repository was changed except this report and its HTML twin.

Measured facts used, from Agentic-lab on 2026-09-02: 59 agent hours, 35 tickets. Build 41 percent,
verification 45 percent, rework after verification 14 percent. One-agent tickets took 14 minutes at
the median, multi-agent tickets 54. More than half of a ticket's elapsed time was waiting.

## 1. Verdict

The harness agrees with the expert consensus on the structural points and is ahead of it on a few:
all state lives on disk and in git, status is a folder, the loop survives a killed terminal or a
compaction, deterministic hooks sit at the edges and the model keeps judgment in the middle, a
plan is agreed before code, decisions are written down with reasons, and a human is reached through
a recorded channel rather than a chat message. Where it diverges from the literature is in how it
spends its checking budget and its context budget. It spent verification on an uncalibrated LLM
judge run per ticket, with no executable ground truth per ticket and no measure of how often that
judge is right; and it loads a 16 KB working agreement into every turn where the literature asks
for a short map and on-demand detail. The measured 59 percent for verification plus rework, and the
54-minute multi-agent median against 14 for one agent, are the predictable price of those two
choices, not a mystery. The 2026-09-02 decision (verify at boundaries, one agent per small ticket)
moves the harness toward the literature. What remains is to make each ticket's "Done when" lines
executable, to put a real gate at the push, to shrink the always-loaded prompt, to write the session
goal to disk, and to build measurement into the loop so the next decision is made on numbers the
harness produces itself.

## 2. Scorecard

Legend: meets / partly / misses. Evidence paths are relative to the repository root. `T/` means
`madhoob-harness/templates/basic/`.

| # | Principle | Source | Result | Evidence in this repository | What an expert would change |
|---|-----------|--------|--------|-----------------------------|-----------------------------|
| 1 | Own your control flow: the loop, its interrupts and its approval points are your code, not the framework's. | Horthy, 12-Factor Agents, factor 8 | meets | `T/.claude/hooks/keep-going.mjs` is a nine-branch decision list (lines 58-282). `factory pause`, `ticket wait`, `ticket own`, the `review-gates` skill. `architecture.html` section 2 documents each branch. | Nothing structural. Add the session goal as an input to that decision (see row 17). |
| 2 | Unify execution state and business state in one serialisable store. | 12-Factor Agents, factor 5 | meets | Status is the folder (`T/.claude/skills/harness-cli/FORMATS.md`, "No status field"). `## Commits` is rewritten from `git log` on every move (`bin/factory.mjs` cmdTicketMove, line 2636 on). Briefs in `.factory/agents/`. | Add the two facts the store still lacks: when each move happened, and what the verifier's findings turned into (row 12). |
| 3 | Launch, pause and resume with simple APIs; durable suspension. | 12-Factor Agents, factors 6 and 8; Anthropic multi-agent research ("resume from checkpoints") | meets | `factory pause` writes `.factory/state/hook-pause`; `next` clears it. `T/.factory/hooks/context-recovery.mjs` re-injects board, open briefs and last green run after a compaction. `T/.factory/hooks/board-commit.mjs` commits the board on every Stop. | Nothing. This is stronger than what the literature describes. |
| 4 | Small, focused agents: 3-10 steps, at most 20; one feature per session. | 12-Factor Agents, factor 10; Anthropic long-running harnesses; Huntley, Ralph loop | partly | `T/AGENTS.md` line 89: "One agent builds one ticket that fits in an hour." But the orchestrator session spans a whole goal, held open by up to 6 continuations (`keep-going.mjs` line 15), and no ticket starts with a fresh context. | Consider a fresh session per ticket: a `claude -p` loop that reads the board, takes one ticket, closes it and exits. The harness already stores everything a fresh session needs. |
| 5 | Own your context window: the smallest set of high-signal tokens; the root instruction file is a map, not an encyclopedia; "would removing this line cause a mistake?" | Anthropic context engineering; 12-Factor factor 3; OpenAI harness engineering; Claude Code best practices | misses | `T/AGENTS.md` is 15,846 bytes (about 4,000 tokens) loaded every turn, plus the 2,690-byte output style. The root `AGENTS.md` carries "## How you write" twice (lines 67 and 245). The user's global CLAUDE.md repeats the pipeline and the subagent rules a second time. The keep-going hook exists because the prose rule "keep going" is not followed (`keep-going.mjs` lines 2-4). | Cut the agreement to a one-page map: the loop, the priority order, where things live. Move the pipeline, the verification tiers, the subagent rules and the writing rules into skills loaded on demand. Convert any rule that must hold every time into a hook. |
| 6 | Give the agent a check it can run; ground truth from the environment at each step; evidence, not assertions. | Anthropic, Building effective agents; Claude Code best practices; Karpathy, generation-verification loop | partly | `T/AGENTS.md` "## Test your work" (line 198) demands exit 0 watched. `ticket checks` records the claim (`bin/factory.mjs` line 2496) but the harness runs nothing. The template `T/.githooks/pre-push` warns and never blocks. `architecture.html` sections 4 and 5 describe a hard pre-push gate (lint, typecheck, test:cov, build) that the template does not ship - that is doc drift. | Ship a pre-push that runs the project's declared check command and blocks on red, with a loud `SKIP_GATE=1` escape. Fix `architecture.html` to describe what the template ships. |
| 7 | Hooks are for what must happen every time; instructions are advisory. Determinism at the edges. | Claude Code hooks docs; Claude Code best practices ("convert it to a hook") | meets | Three Stop hooks and one SessionStart hook in `T/.claude/settings.json`; each is a small script that always exits 0 and decides nothing about the project (`board-commit.mjs` lines 9-11). The design rule is recorded in `.factory/memory.md` 2026-08-05. | Nothing. The one place to add determinism is the push (row 6). |
| 8 | A fresh-context reviewer that never saw the reasoning; tell it to report only correctness gaps, because a reviewer asked for gaps always finds some. | Claude Code best practices, "Add an adversarial review step"; Anthropic evaluator-optimizer | meets | `T/.claude/skills/verify/SKILL.md` section 2 starves the verifier of the plan, the diff and the ticket file. Section 4 triages: only Done-when breakers become tickets, the rest is parked. `.factory/memory.md` 2026-08-19: proof rounds capped at two. | Keep. Add the sentence the best-practices doc adds: "flag only what affects correctness or the stated requirement". Give the verifier a step budget. |
| 9 | Grade outcomes, not paths. Deterministic graders first; LLM graders only where a check cannot reach, and calibrated against a human. | Anthropic, Demystifying evals; Husain and Shankar, evals FAQ; Shankar, Who Validates the Validators | misses | No ticket carries an executable check that decides its own Done-when lines. The verifier is an LLM judge with no measured precision. `verify/SKILL.md` "The limit" admits it: "a finding is a claim, not a fact". `.factory/artifacts/verify-*.md` holds four reports; nothing records how many findings were real. | At grill time write each Done-when line as a command, test or Playwright flow. Record for every verifier finding whether it was filed, parked or rejected, and compute precision per milestone. |
| 10 | Error analysis first: look at the data, count failure modes, build only the evaluators that failures earn. | Husain, Your AI product needs evals; Husain and Shankar, evals FAQ | partly | `README.md` "The loop this repo runs": read the transcript, fix the harness. `.factory/memory.md` holds dated lessons from transcripts (162 identical nudges, 2026-08-06; 17 tickets filed and 0 closed, 2026-08-19). The 59-percent figure was derived by hand once. | Make the loop produce its own numbers: stamp every ticket move with a date and time, record agent count and verifier outcome, and have `factory report` print the split per milestone. |
| 11 | Human leverage is the plan, not the code: research, then plan, then implement; one approval. | Horthy, ACE-FCA; Claude Code best practices, explore-plan-code-commit and "let Claude interview you" | meets | `T/.claude/skills/grill/SKILL.md` steps 1-7; `plan-review/SKILL.md`; `.factory/memory.md` 2026-09-02 "one approval, at the end of grilling". Tickets carry observable Done-when lines (`FORMATS.md`). | Nothing. Grill's "try each access now" step is ahead of the sources. |
| 12 | Contact humans through a structured channel, not a chat message; approval gates for high-stakes actions. | 12-Factor Agents, factors 7 and 8; AIEWF 2026 harness keynote (approval gates on sensitive actions) | meets | `factory ticket wait <id> "<what>"` (`bin/factory.mjs` line 2522); the hook refuses a stop announced only in prose (`keep-going.mjs` line 278). `review-gates` skill: destructive, external, security, product decision. | Nothing. |
| 13 | Durable execution: journal every step so the run can be inspected and replayed; "the model proposes, the harness commits, the receipt proves it". | Govindarajan, AIEWF 2026 "Your Agent Didn't Fail. Your Harness Did."; Anthropic multi-agent research | meets | `board-commit.mjs` commits the board on every Stop with a message derived from the staged diff. `## Commits` comes from git, not prose. Verify reports and briefs are tracked. | The one receipt still missing is the builder subagent's report: it lives only in the transcript. `agent done` could take the report text and store it beside the brief. |
| 14 | Mechanical enforcement: linters and structural tests that inject the correction into the agent's context, so the constraint holds without review. | OpenAI harness engineering | misses | The harness runs no check by design (`.factory/memory.md` 2026-08-05, "guidelines, not gates"). `T/.githooks/*` warn only. No template for a project-level structural check. Defensible for a harness that does not know the project; not defensible at the push. | Keep the CLI out of judging. Put the project's own suite behind the push (row 6), and add a `PostToolUse` lint hook template that feeds the linter's output back to the model. |
| 15 | Bounded execution: budgets, step ceilings, stall detection, stopping conditions. | Anthropic, Building effective agents; AIEWF 2026 recap of the harness discipline | meets | `MAX_CONTINUATIONS = 6` below Claude Code's forced 8 (`keep-going.mjs` lines 11-15); `stalled` after three hand-outs (`bin/factory.mjs` line 3339); proof rounds capped at two; background-stop note after three. | Nothing. |
| 16 | Multi-agent only for work that runs in parallel; it costs about 15x the tokens of a single thread. | Anthropic multi-agent research; Martin, context engineering ("isolate"); Claude Code subagents docs | partly | Measured: 54 minutes multi-agent against 14 single. `T/AGENTS.md` lines 89-94 now say delegate only side-by-side work. But the same file still pre-authorises the Agent tool in a standing paragraph (lines 96-99), and the pipeline step 3 still reads "delegate the parts worth delegating" (line 128 on). | Make the default inline: "build it yourself; spawn only for read-heavy exploration or a second surface". Never spawn a verifier and wait on it in the same turn. |
| 17 | Recitation: keep the goal in recent context; a progress file the next session reads first. | Manus, context engineering (todo.md); Anthropic long-running harnesses (progress file, feature list) | partly | `next` recites the ticket and the hint on every Stop; `context-recovery.mjs` re-reads the board after a compaction; `factory report` writes `.factory/progress.md` (version 5). But the session goal has no file: `.factory/milestones/M000-parked-findings.md`, "The keep-going hook has no notion of a session goal". | `factory goal "<text>" [ids]` writes a tracked goal file; `next` filters to it and returns `stop` with "goal done"; the hook and the recovery hook read it. |
| 18 | Keep the wrong turns in: preserve error evidence, decisions and reasons. | Manus, context engineering; 12-Factor factor 9 | meets | `.factory/memory.md` records decisions with dates and reasons; cancelled tickets stay on the board with the reason; parked findings live in the milestone file; verify reports are kept. | Nothing. |
| 19 | An autonomy slider: the user sets how much the agent decides alone; avoid the stutter-step agent. | Karpathy, Software 3.0; swyx, Agent Engineering ("Authority") | meets | `review-gates` is an optional skill, off by default; `ticket own`; `pause`; three verification tiers in `T/AGENTS.md` lines 154-161. | Nothing. Expose the tier on the ticket (`risk: high`) so the hook and the done-move warning can read it instead of guessing. |
| 20 | The runtime is the trust boundary: sandbox, scoped approvals, no credentials in agent definitions. | Docker at AIEWF 2026; AIEWF harness keynote | partly | `T/.factory/credentials.md` is gitignored and the agreement says never read it (`T/AGENTS.md` "## Decision tracking"). No sandbox and no `PreToolUse` guard ships in the template; the harness leans on Claude Code's own permissions. | Ship one `PreToolUse` guard template for the commands that print secrets, and say in the README that sandboxing is the host's job. |

Count: 9 meets, 8 partly, 3 misses.

## 3. The five findings that matter most

### 1. Verification is spent on an uncalibrated LLM judge instead of on ground truth

What the experts say. Grade the outcome, not the path, and use a deterministic check wherever one
can reach; an LLM grader is for what a check cannot decide, and it has to be calibrated against a
human before its verdicts are trusted (Anthropic, Demystifying evals; Husain and Shankar, evals
FAQ; Shankar, Who Validates the Validators). A reviewer told to find gaps will report gaps even in
sound work, so tell it to flag only what breaks correctness or the stated requirement (Claude Code
best practices). Give the agent a check it can run and have it show the output, not assert success
(Claude Code best practices; Anthropic, Building effective agents).

What the harness does. Until 2026-09-02 a blind verifier ran on most tickets. It reads the whole
codebase fresh, drives the product, and writes findings. Nothing in the loop turns a ticket's "Done
when" line into a command that decides it. Nothing records whether a verifier finding was real. The
verify skill's own last section says a finding is a claim, not a fact.

Measured cost. Verification 45 percent plus rework 14 percent of 59 agent hours. The rework figure
is the part most likely to include chasing findings that were not real; the harness cannot say
how much, because it does not count.

The change. Keep the boundary rule from 2026-09-02. Then make every "Done when" line executable at
grill time: a test, a script, or a Playwright flow written into the ticket before the build starts.
At normal risk that command is the review. Blind verification stays for the high tier and for the
milestone end. Log every verifier finding as filed, parked or rejected, and print precision per
milestone. If precision falls under about one in two, the judge is costing more than it finds.

### 2. The always-loaded agreement is three to four times the size the literature accepts

What the experts say. The root instruction file is a map, not an encyclopedia (OpenAI harness
engineering). Curate the smallest set of high-signal tokens; keep the system prompt at the right
altitude and pull detail just in time (Anthropic context engineering). For each line ask whether
removing it would cause a mistake; a bloated file causes the model to ignore the rules that matter
(Claude Code best practices).

What the harness does. The template agreement is 15.8 KB, about 4,000 tokens, in every turn, and
the output style adds 2.7 KB. In this repository the root agreement carries the writing section
twice, and the user's global CLAUDE.md repeats the pipeline, the subagent rule and the decision
rule a third time. The harness's own record shows the prose does not hold: the keep-going hook
exists because "keep going" in the agreement was not followed, and the hook's reason text repeats
the agreement back to the model (`keep-going.mjs` line 271).

Measured cost. Not measured directly. The literature's claim is that the rules in a long file get
lost, and the harness's history (stopping early, waiting on a sibling, filing tickets without
closing them) is consistent with that.

The change. Cut the agreement to a one-page map: the loop in six lines, the priority order, where
every path lives, and the names of the skills. Move "How much verification", "Subagents", "Plan ->
implement -> verify", "How you write" and "Test your work" into skills the model loads when it
reaches that step. Keep the two facts that must hold every turn in hooks, where they already are.
Then measure: count instruction violations in transcripts before and after.

### 3. The loop does not measure itself

What the experts say. Error analysis comes before evaluators: look at the data, count the failure
modes, and build only the checks the failures earn (Husain). Log every step, so the log is the agent
(AIEWF 2026 harness discipline). The meta loop is quality improvement from logs and review feedback
(swyx, Loopcraft).

What the harness does. It records the right things but not the numbers: `## Checks` and
`## Commits` on the ticket, briefs in `agents/`, decisions in `memory.md`. It does not stamp when a
ticket moved, how many agents it took, how long the verifier ran, or what the findings became. The
59 percent figure came from one manual pass over transcripts. The 2026-09-02 decision ends with
"measure one milestone: if the median ticket is not under 20 minutes, the user pulls the plug" -
and the harness has no command that can answer that question.

Measured cost. The cost is indirect: the decisions in `memory.md` are made on one-off counts, and
the next one will be too.

The change. `ticket move` appends a dated line to a `## Timeline` section on every transition (it
already rewrites `## Commits` there). `agent start` and `agent done` already carry timestamps; add
the report length and the outcome. `verify` records each finding's fate in the report. `factory
report --milestone <id>` then prints median ticket time, the build-verify-rework split, the
single-agent versus multi-agent medians and verifier precision. The 20-minute decision becomes one
command.

### 4. Delegation is still the default, and the wait is structural

What the experts say. Multi-agent costs about 15x the tokens of a single thread and pays only for
work that truly runs in parallel (Anthropic multi-agent research; Martin). Keep agents small and
short (Horthy, factor 10). Use subagents to keep verbose exploration out of the main context, and
the main thread for the change itself (Claude Code subagents docs and best practices). One feature
per session with a clean state (Anthropic long-running harnesses; Huntley).

What the harness does. The agreement now says one agent per ticket under an hour. The same file
still carries a standing paragraph requesting the Agent tool in every session, and the pipeline
step 3 still says "implement via agents". The verify skill says spawn the verifier in the
background and keep working, which in practice means the orchestrator ends its turn and waits; the
keep-going hook then counts background stops. The orchestrator also holds one long session across
a goal, with a continuation budget, rather than a fresh context per ticket.

Measured cost. 54 minutes median for a multi-agent ticket against 14 for one agent. More than half
of elapsed ticket time was waiting.

The change. Make inline the default in words as plain as the current delegation request: "build the
ticket yourself; spawn a subagent only for a read-heavy investigation or a second surface that
does not touch your files." Never spawn a verifier and wait in the same turn; run it at the
boundary where several tickets are checked at once. Then try the fresh-session shape the literature
converges on: a small driver that runs `claude -p` per ticket, each session reading the board,
taking one ticket, closing it and exiting. Every fact such a session needs is already on disk,
which is the one thing most Ralph-style loops lack.

### 5. The session goal lives only in the transcript, and the audit page describes gates the template does not ship

What the experts say. Recite the goal into recent context and keep a progress file the next session
reads first (Manus; Anthropic long-running harnesses). Unify all execution state in one store
(Horthy, factor 5). Documentation that drifts from the harness is entropy the agents will act on
(OpenAI harness engineering).

What the harness does. The board, the briefs and the checks are on disk; the goal the user named is
not. `M000-parked-findings.md` records the result: once the goal's tickets close, the hook pushes
the next unblocked ticket from any milestone, twice in one turn. After a compaction the goal is
gone. Separately, `architecture.html` sections 4, 5 and 6 describe a hard pre-push gate, a
`sst-guard.mjs` PreToolUse hook, and a done-move warning on a missing verify report; the template
ships a warn-only pre-push, no PreToolUse hook, and a done-move warning on missing checks only.

Measured cost. Not measured. The parked finding names two wasted continuations in one turn.

The change. `factory goal "<text>" [ticket ids]` writes a tracked `.factory/goal.md`. `next` returns
only tickets in the goal, and `stop` with "goal done, hand back" when they are all closed; the
keep-going and context-recovery hooks read the same file. Rewrite `architecture.html` from the
template as it is, and add a test that fails when the page names a hook or a gate the template
does not contain.

## 4. Where the harness is ahead of the literature, or deliberately different

- **Status is the folder.** No status field, no cache, nothing to drift; the CLI refuses to work
  from an ambiguous board. This goes past factor 5's "one store". Defensible.
- **The board commits itself.** A pathspec-limited commit of `.factory/` on every Stop, with the
  message derived from the diff, so the board's history exists without anyone remembering. No
  source in this audit describes it. Defensible; the parked finding that it cannot commit its own
  arrival is the one edge.
- **A Stop hook that says a thing once.** Keyed to the board signature, budget below the host's
  forced override, silent on background work, silenced by a user pause file. The Ralph-style
  plugins force continuation; this one reminds and records why. The 162-nudge incident in
  `memory.md` is the evidence it was earned. Defensible.
- **The verifier is starved of the plan.** Claude Code's adversarial review hands the reviewer the
  plan; this harness hands it only the requirement. Stronger for high risk, and the 2026-09-01
  case (two tickets, one failed, five more problems) shows it finds things. Defensible at the high
  tier and at milestone end; too expensive as a per-ticket default, which the harness now agrees
  with.
- **Guidelines, not gates.** The CLI never runs a check or judges a pass. OpenAI and the AIEWF 2026
  harness talks go the other way: mechanical enforcement, the harness commits. The harness's reason
  is recorded (a blocking hook gets turned off; the CLI cannot know the project). Defensible for
  the CLI. Not defensible at the push: a warning at the one boundary where wrong work leaves the
  machine is the cheapest gate in the system left open.
- **Parked findings with a two-round cap.** An original answer to the problem the best-practices
  doc names (a reviewer always finds gaps): breakers become tickets, the rest is parked for the
  user, and after two proof rounds the agent moves on. Born from 17 tickets filed and 0 closed.
  Defensible.
- **Grill checks access up front.** Step 2 of `grill` tries every account, key and repository the
  work needs before the one approval. The interview-me pattern in the sources stops at questions.
  Ahead.
- **Simplified Technical English as an output style.** No source asks for it. It costs 2.7 KB a
  turn and buys a readable record. Defensible, and a candidate for the on-demand tier if the
  context budget is cut.
- **The harness runs on itself, across hosts.** The repository keeps its own board and plans
  adapters for Codex, Cursor and OpenCode. That matches the AIEWF 2026 line that the model is a
  commodity and the harness is the moat, and OpenAI's reflexive loop. Ahead in intent; the
  adapters are still todo (F001-F005).

## 5. The speed question

The complaint: tickets take too long, and 59 percent of the time goes to verification and rework.

What the literature says about verification cost. Karpathy names verification as the bottleneck of
the generation-verification loop: the fix is to make each verification fast and cheap, and to keep
the leash short so there is less to verify at a time (Software 3.0). Husain says teams spend 60 to
80 percent of effort understanding failures, and that most automated evaluators should not be built
- only the ones a repeated failure earns (evals FAQ). Anthropic ranks graders by cost: deterministic
checks are fast, cheap and reproducible; model graders are flexible but need calibration; human
review is the slowest (Demystifying evals). OpenAI's team spends on prevention - linters and
structural tests that correct the agent inside the loop - rather than on review after the fact
(harness engineering). Horthy puts the human hours on the plan, because a bad plan line becomes
hundreds of bad code lines (ACE-FCA). Huntley's rule is that the wheel has to turn fast: done means
tests pass and the commit lands (Ralph).

Evals versus blind verification. An eval is a fixed check with a known answer, run every time,
cheap, and its grader is trusted because it was calibrated. Blind verification, as this harness does
it, is a fresh LLM judge with no fixed answer, run once per unit of work, expensive, and its
precision is unknown. The literature uses the second kind sparingly, for what the first kind cannot
reach: a UI journey, a security review, a milestone where several green tickets have to add up to
one outcome. Shankar's finding that criteria drift while grading is a further warning: a judge
without written criteria will invent some, and each invented criterion is rework.

Where to spend checking time. In this order: the plan (cheapest to fix, largest effect); a
deterministic check per Done-when line, written before the build and run by the builder; the
project's own suite at the push, as a real gate; a fresh-eyes pass at the milestone end and on
high-risk tickets only.

Direct recommendation.

1. Keep the 2026-09-02 rule: blind verification at a milestone end or before a push, never per
   ticket. It is the right rule and the literature backs it.
2. At grill time, write each "Done when" line as a command, test or Playwright flow and put it in
   the ticket. At normal risk that command is the review, and `ticket checks` records it. No
   verifier is spawned for a normal ticket.
3. Turn the template pre-push into a gate that runs the project's declared check command and blocks
   on red, with a loud skip flag. That moves the last line of defence from a 30-minute agent to a
   30-second command.
4. Brief the verifier, when it does run, to report only Done-when breakers with a reproduction, and
   give it a step budget. Record each finding's fate and print precision per milestone.
5. Build inline by default. Never end a turn waiting on a verifier. Consider one fresh session per
   ticket instead of one long session with continuations.
6. Measure one milestone with numbers the harness prints: median ticket time, the
   build-verify-rework split, and verifier precision. Targets that the literature supports: median
   under 20 minutes, verification plus rework under 30 percent, verifier precision above one in two.
   If precision is below that, drop the blind pass to milestone end only.

Expected effect: the 14-minute single-agent median becomes the norm rather than the exception, the
build share rises from 41 percent toward two thirds, and the verification that remains is the kind
that finds the five-problems ticket rather than the kind that reads a rename.

## 6. Sources

Primary sources are listed first. The OpenAI post returned HTTP 403 to this audit's fetch; its
content was read through two secondary summaries, named below.

- Dex Horthy, 12-Factor Agents (AI Engineer World's Fair talk and repository):
  https://github.com/humanlayer/12-factor-agents - factors 5, 8 and 10 read in full:
  https://github.com/humanlayer/12-factor-agents/blob/main/content/factor-05-unify-execution-state.md
  https://github.com/humanlayer/12-factor-agents/blob/main/content/factor-08-own-your-control-flow.md
  https://github.com/humanlayer/12-factor-agents/blob/main/content/factor-10-small-focused-agents.md
- Dex Horthy, Advanced Context Engineering for Coding Agents (research, plan, implement):
  https://github.com/humanlayer/advanced-context-engineering-for-coding-agents/blob/main/ace-fca.md
- Anthropic, Building effective agents:
  https://www.anthropic.com/engineering/building-effective-agents
- Anthropic, Effective context engineering for AI agents:
  https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents
- Anthropic, Effective harnesses for long-running agents:
  https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents
- Anthropic, How we built our multi-agent research system:
  https://www.anthropic.com/engineering/multi-agent-research-system
- Anthropic, Demystifying evals for AI agents:
  https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents
- Claude Code, Best practices (verification, adversarial review, CLAUDE.md length):
  https://code.claude.com/docs/en/best-practices
- Claude Code, Hooks: https://code.claude.com/docs/en/hooks
- Claude Code, Subagents: https://code.claude.com/docs/en/sub-agents
- OpenAI, Harness engineering: leveraging Codex in an agent-first world:
  https://openai.com/index/harness-engineering/ - read via
  https://www.infoq.com/news/2026/02/openai-harness-engineering-codex and
  https://madplay.github.io/en/post/harness-engineering
- Lance Martin, Context Engineering for Agents:
  https://rlancemartin.github.io/2025/06/23/context_engineering/
- Manus, Context Engineering for AI Agents: Lessons from Building Manus:
  https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus
- Hamel Husain, Your AI product needs evals: https://hamel.dev/blog/posts/evals/
- Hamel Husain and Shreya Shankar, Frequently asked questions about AI evals:
  https://hamel.dev/blog/posts/evals-faq/
- Shreya Shankar et al., Who Validates the Validators? (UIST 2024):
  https://arxiv.org/abs/2404.12272
- swyx, Agent Engineering: https://www.latent.space/p/agent
- swyx, AIEWF 2026 daily dispatch (loops, software factories):
  https://www.latent.space/p/aiewf-daily-dispatch-loops
- Andrej Karpathy, Software 3.0 (Y Combinator AI Startup School), as recorded by Latent Space:
  https://www.latent.space/p/s3
- AI Engineer World's Fair 2026 schedule, including Vinoth Govindarajan (OpenAI), "Your Agent
  Didn't Fail. Your Harness Did.": https://www.ai.engineer/worldsfair/schedule.pdf
- AI Engineer World's Fair 2026 recap (loops, verification, harness; Krieger keynote):
  https://www.truefoundry.com/blog/aiewf-2026-loops-harness-engineering
- Docker, AI Engineer World's Fair 2026: the runtime is where agent trust is won:
  https://www.docker.com/blog/ai-engineer-worlds-fair-2026-the-runtime-is-where-agent-trust-is-won/
- Geoffrey Huntley, Ralph Wiggum as a software engineer: https://ghuntley.com/ralph/

Repository evidence read for this audit: `README.md`, `architecture.html`, `AGENTS.md`,
`madhoob-harness/templates/basic/` (agreement, hooks, settings, git hooks, skills),
`madhoob-harness/bin/factory.mjs` (help output and the command implementations named above),
`.factory/memory.md`, `.factory/milestones/M000-parked-findings.md`, the board via
`node madhoob-harness/bin/factory.mjs ticket list` and `next --json --peek`. `npm test` in
`madhoob-harness/` was run once and passed: 242 tests, 0 failures.
