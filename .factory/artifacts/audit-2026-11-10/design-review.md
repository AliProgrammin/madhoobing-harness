# Design review of madhoob-harness - 2026-11-10

Scope: the design of the harness, not the correctness of its code. Method: a fresh project
from `factory init` in a temp dir, three tasks walked with the CLI and the hooks, and a
comparison with published guidance. The temp dir is deleted. The repository has no edit and no
commit from this review, other than this file.

Each finding is marked **Fact** (measured, with a file or a url) or **Opinion** (my judgement).

## 0. Summary

- The mechanisms are mostly right: a board on disk, `next` with a hint, a quiet stop hook, blind
  verification at boundaries, decision memory with an index.
- The text is the problem. The always-loaded text is about 28 KB (about 7,000 tokens) in a fresh
  project. About 55 to 60 percent of the agreement is not needed in a typical session.
- The small-bug path is not light. To the letter it costs 10 to 13 tool calls and about 9,000
  tokens of reading before and around a fix of 5 to 8 calls.
- The harness has no behavioral evals. Its own measurement doc says so. Each rule is pinned by a
  regex test, and the byte cap moves up with each feature. Text can only grow.
- Three design errors need a fix: a wait that carries a default is never built, the small-change
  path is not defined, and the user-level instruction file contradicts the agreement with no rank.

## 1. Walk-throughs

Measured sizes in the fresh project (Fact):

| Loaded at session start (Claude Code) | Bytes | Tokens (about) |
| --- | --- | --- |
| `AGENTS.md` (351 lines, 3,772 words, about 327 sentences) | 21,607 | 5,200 |
| `.factory/project.md` (import) | 1,006 | 250 |
| `.claude/output-styles/simple-english.md` | 2,690 | 670 |
| 13 skill descriptions | about 3,200 | 800 |
| Total | about 28,500 | about 7,000 |

In this repository the agreement is 23,095 bytes, the skill count is 23, and the memory Index is
8,586 bytes (118 lines, about 2,100 tokens). The session start is about 10,000 tokens there.

Read on demand: `./factory help` 2,959 bytes; `help ticket` 4,670; `help next` 2,231;
`harness-cli/SKILL.md` 17,316; `FORMATS.md` 4,185; `verify` 8,288; `frontend-design` 8,340;
`design-mock` 5,794; `plan-review` 5,186; `grill` 5,066.

### (a) "Fix this small bug"

What the text tells a new agent to do:

1. Run `./factory help` before the first call (agreement, "The factory CLI").
2. Run `help <command>` for each command it will use (`harness-cli` skill, "Learn the surface
   first"). For ticket, next, goal and report that is 9,300 bytes.
3. Read the `harness-cli` skill ("Use at the start of a session") and `FORMATS.md` before it
   writes a ticket.
4. Read the memory Index.
5. `ticket new --type bug`, then edit the file: Goal and Done when.
6. `ticket move in-progress`. Reproduce the bug end to end. Fix. Run the checks. Commit with the
   ticket id.
7. `ticket move in-review`. One review against the Done when list (Normal level).
8. `ticket checks` (the CLI asks for it on two moves). `ticket move done`.
9. `report --ticket`, then repeat the bullets word for word in the reply.
10. `goal done`. Then the final reply lists each command, exit code, where it ran and what was
    not checked.

Cost (Fact, from the run): 8 or 9 CLI calls, 1 file edit and up to 3 reads of ceremony. Reading
is about 9,000 tokens above the 7,000 always loaded. The fix needs 5 to 8 calls. A CLI call takes
0.07 s, so the cost is turns and tokens, not CPU time.

Where I was unsure (Fact: the text does not answer):

- Does a small bug need a ticket? "Move a ticket to in-progress before you build it" and "Start
  the commit subject with the ticket id" say yes. The commit-msg hook says "no ticket id ... Fine
  when intended". The stop hook stays quiet with no ticket. The light path exists in the
  mechanism, but the agreement never names it.
- "All other work starts at step 2. It still opens with the handoff line." A one-line bug fix
  then opens with "Grilling done. Moving to implementing." with no grill.
- After the fix, `next` returns `plan` and the skill says "This is not a reason to stop". The
  agreement says run `goal done` and stop. Both apply.
- `ticket checks` is not in the agreement, but the CLI prints "no checks recorded" on the move to
  in-review and again on the move to done.

Other facts from the run:

- I moved B001 to `done` with the template text still in it ("One sentence on what has to become
  true", "Something you can observe being true or false"). No warning came.
- The first ticket on an empty board printed "The board is growing: 1 open now against 0 at the
  last ./factory next ... make sure building keeps pace."

Verdict (Opinion): not light. The ceremony is equal to or larger than the work.

### (b) "Build this unclear feature with a UI"

Steps the text asks for: help; memory Index; `grill` (inspect, research, check access);
`design-mock` at once, which tells you to read `frontend-design`; `browser` to hand over the url;
`plan-review` with Lavish through `npx -y lavish-axi`; one batch of questions; one approval; the
handoff line; `milestone new` plus Goal and Ships when; tickets as vertical slices; then the loop
per ticket with `browser-qa`; `verify` at the milestone end; `verify run` receipt; report.

Cost (Fact): 9 skills, about 60 KB, about 15,000 tokens of reading. About 12 to 15 calls before
the first product code, not counting the mock.

Opinion: for a multi-hour feature this cost is fair. This is the task the harness is designed
for, and it shows.

Where rules pull apart (Fact: both texts exist):

- "Start the clear part of a request at once" against "ask all remaining questions in one batch,
  and stop" against one approval before the handoff line. For an unclear feature the "clear part"
  is not defined.
- `design-mock` says "Spend real effort here" and "looks like something already shipped". `grill`
  says build it before the questions. An answer can then discard the mock.
- One approval uses three surfaces: the mock file, the Lavish page, and the questions in chat.
- Lavish runs through `npx -y`, unpinned. D015 says nothing is installed globally. Offline, the
  one approval surface fails.
- This install: the user-level `~/.claude/CLAUDE.md` says "enter plan mode", "blind verification"
  for "every non-trivial task", memory in "current project dir memory.md", and "local .html files".
  The agreement says Lavish, risk-matched verification and `.factory/memory.md`. The priority
  list does not rank the user-level file.

### (c) "Continue" on 6 tickets, 2 that wait on the user

Run (Fact): `goal continue`, then `next` returned F001 with the exact next command. Two calls to
real work. `status` shows both waits. This path is clear and fast.

Problems:

- Fact: `goal continue` and `next` do not show the two waits. The user typed "continue", so the
  user is at the keyboard. That is the cheapest moment to get the answers. No rule says to ask.
- Fact: F003 waited with "default: Stripe test mode". `next` skipped it. The agreement says a
  wait is only for a ticket that "cannot pass without the answer" and also says "Name your
  default in it". If a default exists, the ticket can be built. If it cannot pass, a default has
  no meaning. As built, the default is never taken.
- Fact: per ticket the loop asks for 3 moves, `checks`, `report`, and the bullets again in the
  reply. For 4 tickets that is about 20 CLI calls and 4 reports.

## 2. Comparison with published guidance

### Matches

| Harness | Guidance |
| --- | --- |
| Board, progress file, one ticket at a time, commits per ticket | Anthropic long-running harness: feature list, progress notes, one feature at a time, git. https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents |
| Stop hook tied to board state, cap 6 below the host cap 8 | "for runs nobody's watching, `/goal` or a `Stop` hook enforces it". https://code.claude.com/docs/en/best-practices |
| Blind verifier with a starved brief | "reviews the diff in a fresh subagent that never saw your conversation"; agents "reliably skew positive when grading their own work". https://www.anthropic.com/engineering/harness-design-long-running-apps |
| Triage, park the rest, two proof rounds | "A reviewer that's asked to find problems will always find something." (best-practices) |
| Verification at boundaries, not per ticket | The evaluator moved "to a single pass at the end of the run" (harness-design) |
| Memory Index plus `memory show <id>` | "just in time" context with "lightweight identifiers". https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents |
| Procedures in skills | "Put team procedures in skills" (best-practices) |
| "A markdown rule does not enforce a runtime action" (D006) | "`CLAUDE.md` is for guidelines ... If something has to happen every time, make it a hook" (best-practices) |
| Reports in Simplified Technical English | "Write mostly in the style of ASD-STE100". https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2 |
| Subagents only for independent work | "Handing the same task to a subagent doesn't make the answer any better." (best-practices) |
| No caps, no IMPORTANT in the agreement | "piling on emphasis mostly makes Claude over-apply the rule" (best-practices) |

### What the guidance warns against, and the harness does

1. **Long always-loaded file.** Fact: 351 lines, 21.6 KB. Guidance: "target under 200 lines per
   CLAUDE.md file. Longer files consume more context and reduce adherence." "Imports ... don't
   reduce its context cost." https://code.claude.com/docs/en/memory . Codex stops at 32 KiB
   combined; the agreement alone uses 66 percent (70 percent in this repo).
   https://learn.chatgpt.com/docs/agent-configuration/agents-md . HumanLayer keeps its root file
   under 60 lines and counts about 150 to 200 instructions as the reliable limit.
   https://www.humanlayer.dev/blog/writing-a-good-claude-md . A study found that context files
   "tend to reduce task success rates" and raise cost by more than 20 percent; it recommends
   "only minimal requirements". https://arxiv.org/abs/2602.11988
2. **Content that is not for every task.** "every line in it takes a little of Claude's attention
   on every task, whether it's relevant or not." Fact: "Agent runtimes" (1,092 bytes) describes
   install wiring. Heartbeat, hand-off and usage limits (about 1,300 bytes) serve multi-session
   work. "Hill-climb goals", "Machine load", cloud mode and "Pages stay on this machine" serve a
   minority of sessions.
3. **Rules the model follows by default.** "Think before coding", "Surgical changes", "Do the
   actual work", "Keep the platform in sync" (about 1,750 bytes). Guidance: "only write down what
   Claude can't find on its own." Opinion: weaker models on other hosts gain from some of them.
4. **Rules with no reason.** Fact: a search for "because", "so that" and ", so" finds 3 hits in
   about 327 sentences. The skills do carry reasons (`verify`, `parallel-agents`). Guidance:
   "Providing context or motivation behind your instructions ... help it deliver more targeted
   responses"; "rewrite absolute rules so that they state their scope and reason".
   https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices
5. **Absolute rules.** Fact: "never" 11 times, "do not" 18 times. Examples: "Hold the surface you
   changed to pixel perfection", "Never cut a warning or a risk". Guidance: Fable 5.2 "follows
   these instructions closely, so it might ask for approvals it doesn't need or hold back routine
   work"; "Write the exception into the rule."
6. **Hard style limits.** Fact: the output style sets 20 and 25 words per sentence, bans should,
   would, may, might and could, and adds a self-check on each reply. Guidance: "a hard limit such
   as 'one instruction per sentence, in 20 words or fewer' can make its prose choppy. Remove the
   rules you no longer need." Opinion: the ban on may and might removes honest uncertainty. It
   pulls against "Keep your account of what works complete and true."
7. **Duplicates.** Fact: the STE rule is in the agreement, the output style and the skill. The
   receipt schema is in `verify`, `harness-cli` and `docs/harness-measurement.md`. Heartbeat and
   hand-off are in the agreement and `harness-cli`. The skills menu in the agreement repeats what
   Claude Code and Codex list themselves. Guidance: "if two instructions contradict each other,
   Claude may pick one arbitrarily."
8. **Notes that build up.** Fact: the Index here has 118 of 120 lines. Many are events, not
   rules: D052 "plan is approved", D106 "Close the old herdr sessions", D115 "motion film brief",
   D097 "Create a general marketing workspace on the Desktop". Guidance: "Memory files, notes,
   and instruction files collect cautions over time ... delete the cautions whose reason no longer
   holds."
9. **Dense tool documentation.** Fact: `help ticket` is one paragraph of 4,670 bytes that mixes
   usage with design history. Guidance: "bloated tool sets ... lead to ambiguous decision points"
   and "invest just as much effort in creating good agent-computer interfaces".
   https://www.anthropic.com/engineering/building-effective-agents

### Proven practice the harness lacks

1. **Behavioral evals.** "Create evaluations BEFORE writing extensive documentation."
   https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices . "Every
   component in a harness encodes an assumption about what the model can't do on its own" and
   these "can quickly go stale". Fact: `docs/harness-measurement.md` says its cases are "static,
   reasoned cases, not empirical agent trials". `test/agreement.test.mjs` and
   `test/instructions.test.mjs` hold about 117 regex assertions on wording. The byte cap is 19,930
   and the file is 19,927; the comment shows the cap rose from 17,892.
2. **Orientation at session start.** Anthropic's harness reads progress and the feature list at
   the start of each session. Fact: `context-recovery.mjs` runs only for `SessionStart` with the
   matcher `compact`. A new session gets no board state until it runs commands.
3. **The check command in front.** "the single most useful line in your `CLAUDE.md` is the
   command that runs it." Fact: `project.md` has the labels, empty, and nothing asks the agent to
   fill them.
4. **A reviewer that cannot edit.** "Give a custom subagent ... only `tools: Read, Grep, Glob`
   ... enforced by Claude Code rather than requested in a prompt." Fact: the blind verifier is a
   general subagent.
5. **An audit of other instruction files.** Claude Code has `/doctor prompt-audit`. The harness
   does not point to it, and its priority list has no user-level file.

## 3. Verdict for each mechanism

| Mechanism | Verdict | How, and why | Risk |
| --- | --- | --- | --- |
| Agreement (21.6 KB) | Simplify | Core of 9 KB or less, 120 lines or less. See the split below. | A removed rule was the one that held a weak host. Guard with evals. |
| Stop hook | Keep | Says a thing once, has a cap, pushes only a session that took work. Shorten the push text: it repeats the question rule in 6 lines. | Low. |
| Memory Index, cap 120 | Simplify | Keep index plus show by id. Index lines state the rule, not a title. Events and approvals go to the ticket or milestone. Warn at the cap; do not refuse (`add` refuses at 120, which is a gate against D016). | An old event that still matters is lost. Keep the archive. |
| Verification levels, blind verify | Keep | The best-designed part. Cut the receipt and anchor text to one place. Give the verifier a read-only agent definition. | Low. |
| Grill, plan, mock | Keep, simplify the edges | Keep for unclear work. Remove the handoff line for work with no grill. Define "clear part". Pin or vendor Lavish. | The mock-at-once rule (D139) is the owner's decision: keep it, but let fidelity follow how settled the scope is. |
| simple-english for every word | Simplify | One home (the output style). Style, not law: no hard word counts, no modal ban, no self-check step. Permit "may" for real uncertainty. | Reports get a little longer. D031 is the owner's decision. |
| Heavy queue | Keep | A real machine problem, solved in the CLI, not in prose. Move the "Machine load" section to `project.md` and the `parallel-agents` skill. | Low. |
| Slots | Keep | Already on demand in `parallel-agents`. | Low. |
| Learned skills | Keep, add a retire rule | Agent-written text with no approval grows. Each skill costs a menu line and a description in every session. Write one only at the second occurrence, name it in the report, retire unused ones (D144 plans this). | Stale lessons mislead; the study above found generated context files lower success. |
| Heartbeat and hand-off | Keep the mechanism, remove the prose | The CLI already says who holds a ticket and passes the hand-off note. The agreement spends about 1.3 KB on it in every session. | The text admits a live session "can lose its ticket" after 30 quiet minutes. That is a hole written up as a rule. |
| `./factory help` before first call | Remove | Each result already carries the exact next command. | An agent guesses a flag; the CLI exits 2 and says so. |
| Per-ticket `report` plus word-for-word repeat | Simplify | One report at the end of the goal by default. | A long run gives the user fewer mid-run notes. |

Split of the agreement (Opinion, from the section sizes measured):

- **Every session, about 8 to 9 KB:** instruction priority; the loop in 10 lines; questions and
  defaults; git commits; surgical changes (short); external state; test your work (short);
  verification levels (short); unrelated defects; decision tracking (short); one line on style.
- **To skills or CLI hints, about 9 KB:** agent runtimes; heartbeat, hand-off and usage limits;
  subagent job timeouts; hill-climb; machine load; pages; the pipeline detail; the skills menu.
- **Only when `mode: cloud`:** the cloud paragraph.
- **Cut or shrink, about 2 KB:** think before coding; do the actual work; keep the platform in
  sync.

## 4. The 10 changes with the highest value, in order

1. **Build paired behavioral evals and make them the gate for agreement text.** Four task classes
   are already named in `docs/harness-measurement.md`. Replace the wording regexes and the rising
   byte cap with a budget that only goes down. Effect: each later change is safe to make. Risk:
   run cost. Measure: acceptance rate, time to an accepted result, tool calls before the first
   source edit, tokens, on the same tasks with and without each block.
2. **Cut the agreement to 9 KB and 120 lines.** Effect: about 3,000 tokens less per session and
   better adherence to what stays. Risk: a lost rule. Measure: bytes, plus no regression in the
   evals of change 1.
3. **Name the small-change path.** One sentence in the agreement and one command that opens,
   closes and reports a ticket (or no ticket). Effect: task (a) drops from 10 to 13 ceremony calls
   to 2 or fewer. Risk: agents call large work small. Measure: calls and minutes before the first
   source edit on task (a).
4. **Orient the session with the existing SessionStart hook.** Run it on startup and resume, not
   only on compact. Inject about 10 lines: goal, ticket in progress, waits on the user, check
   commands. Then delete "run help first" and "read the Index". Risk: D134 says no new hooks; this
   is one matcher on a present hook, and it is the owner's call. Measure: calls before work;
   wrong-ticket pickups.
5. **Fix the wait with a default, and show waits when the user returns.** A ticket with a default
   is built with it and marked as assumed. `goal continue` and `next` print the open questions in
   local mode. Effect: fewer tickets left idle. Risk: an assumed default is wrong. Measure: task
   (c): tickets built at the end; whether the first reply asks both questions.
6. **Slim the CLI help and `harness-cli`.** Help is a synopsis plus one line per subcommand. The
   skill goes from 17 KB to 6 KB; modes, outbox, receipts and heartbeat move to reference files
   one level down. Effect: about 5,000 tokens less on tasks (a) and (b). Risk: low. Measure:
   bytes read on each walk-through.
7. **Make simple-english a style in one place.** Remove the hard counts, the modal ban and the
   self-check. Put reasons back into rules. Risk: D031. Measure: the owner rates paired reports
   blind; count claims with unstated uncertainty.
8. **Make the Index hold rules.** Each line states the rule. Events move out. No refusal at the
   cap. Effect: here, 118 lines to about 50, about 1,200 tokens less. Risk: lost history; the
   archive covers it. Measure: lines; an agent finds the governing decision with one `memory show`.
9. **Reconcile the instruction sources.** A read-only `factory doctor` lists other loaded files
   (`~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`, nested files), checks the Codex 32 KiB total, and
   names contradictions. Add the user-level file to the priority list. Measure: in this install,
   4 contradictions to 0.
10. **Cut the noise per ticket, and add two cheap guards.** Warn on template text at a move. Drop
    "The board is growing" at small counts. Ask for `ticket checks` once. Ship a read-only
    verifier agent and an allow list for `./factory` and the check commands. Measure: CLI calls
    per ticket from 5 or 6 to 3; permission prompts per run.

## 5. Do not change

- The board as files, with the folder as the status.
- `next` with a reason and the exact next command. This is the best pattern in the harness; move
  more rules into it.
- The stop hook design: one engine, thin adapters, say once, a cap, `goal done` for the agent and
  `pause` for the user.
- "Questions and defaults" as one section: one batch before the handoff, defaults after it.
- Blind verification at a boundary with a starved brief, triage, and two rounds.
- Vertical-slice tickets with Done when lines a person can see pass or fail.
- "External state": "Credentials grant access. They do not grant scope." It is specific, it has
  scope, and a model does not do it by default.
- "A check is green only after you ran the command and saw exit code 0."
- The CLI that reports and never judges or gates; nothing installed globally.
- The heavy queue as a CLI mechanism, and the pre-commit guard on `credentials.md`.
- The skills that give reasons (`verify`, `parallel-agents`). Write the agreement like them.

## 6. Limits of this review

- I did not run agent trials. Token counts are estimates at about 4 bytes per token.
- The stop hook reads the host transcript. My simulated stops had none, so I saw no push. I read
  the push text in `engine.mjs`.
- I read `plan-review` and `design-mock` in part, and did not read `adopt`, `browser-qa`,
  `security-check`, `frontend-design` or `red-team-review` in full.
- I did not run the test suites.
