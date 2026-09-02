# Metrics for comparing two ways of running an AI coding agent

Research date: 2026-09-02. Read-only research. No repository changes.

Setup A: a bare Claude Code session with only an AGENTS.md.
Setup B: a session run under a harness (ticket board, hooks, blind verification, mandatory checks).

The question: which metrics do practitioners use, how do they define each, and how do you compute
each from a Claude Code transcript (JSONL) or a git log.

## 0. The two data sources you compute from

### Claude Code transcript JSONL
Location: `~/.claude/projects/<project-slug>/<sessionId>.jsonl`. One JSON object per line.
Fields that matter for metrics (from Claude Code docs and community write-ups:
https://code.claude.com/docs/en/sessions, https://claude-dev.tools/docs/jsonl-format,
https://liambx.com/blog/claude-code-log-analysis-with-duckdb):

- `type`: `user` or `assistant` (also `summary`, `system`, snapshots).
- `timestamp`: ISO time of the record.
- `uuid`, `parentUuid`, `sessionId`, `cwd`, `gitBranch`, `version`, `isSidechain` (subagent).
- `message.content[]`: blocks of `text`, `thinking`, `tool_use` (`id`, `name`, `input`),
  `tool_result` (`tool_use_id`, `is_error`, content).
- `message.usage`: `input_tokens`, `output_tokens`, `cache_creation_input_tokens`,
  `cache_read_input_tokens`. `message.model`.
- User interruptions appear as user text blocks that start with `[Request interrupted by user`.
  A permission denial appears as a `tool_result` with `is_error: true` whose text says the user
  did not want to proceed with the tool use.

Definitions used below:
- A **prompt** is a `user` record whose content has a text block and no `tool_result` block.
- A **turn** is one prompt plus every assistant and tool record until the next prompt.
- An **action** is one `tool_use` block.
- An **API call** is one `assistant` record with `message.usage`.

### Claude Code OpenTelemetry export
If you enable `CLAUDE_CODE_ENABLE_TELEMETRY=1`, Claude Code emits the same things as metrics and
events, with names you can reuse as your metric names:
`claude_code.token.usage` (type: input, output, cacheRead, cacheCreation), `claude_code.cost.usage`
(USD), `claude_code.lines_of_code.count` (type: added, removed), `claude_code.commit.count`,
`claude_code.pull_request.count`, `claude_code.active_time.total` (type: user, cli),
`claude_code.code_edit_tool.decision` (accept, reject), events `claude_code.tool_result`
(`success`, `duration_ms`, `error_type`), `claude_code.tool_decision` (`decision`, `source`:
config, hook, user_permanent, user_temporary, user_abort, user_reject), `claude_code.api_request`
(`cost_usd`, `duration_ms`, tokens), `claude_code.api_error`.
Source: https://code.claude.com/docs/en/monitoring-usage

### Git log
`git log --format='%H %at %an %s' --numstat` gives commits, times, files, lines added and removed.
`git log --all --diff-filter=...`, `git revert` markers and "fix"/"revert" subjects give rework.

## 1. SWE-bench and similar benchmarks

| Metric | Definition | Compute from transcript / git | Source |
|---|---|---|---|
| Resolve rate (% resolved) | Share of task instances where the agent's patch makes every FAIL_TO_PASS test pass and every PASS_TO_PASS test still pass. Binary per task. | Per task: run the task's own tests after the session. resolved = all named tests green. Rate = resolved / tasks. | SWE-bench https://www.swebench.com/ ; SWE-agent paper https://arxiv.org/abs/2405.15793 |
| pass@k | Probability that at least one of k trials of the same task resolves it. | Run each task k times (k sessions). | Multi-SWE-bench https://arxiv.org/pdf/2504.02605 ; Anthropic evals post (below) |
| Average cost per instance | Mean API inference cost per task in USD. SWE-agent reports it averaged over resolved instances, and also reports cost of failed runs separately (median $1.21 for success vs mean $2.52 for failure with GPT-4). | Sum `message.usage` tokens per session by `message.model`, multiply by the model price sheet (input, output, cache write, cache read). Divide by tasks. | SWE-agent https://arxiv.org/abs/2405.15793 |
| Steps per instance | Number of agent actions (tool calls) in a run. SWE-agent: median 12 steps for success vs mean 21 for failure. SWE-smith: mean 24.9 vs 29.1 steps. | Count `tool_use` blocks per session. | SWE-agent https://arxiv.org/abs/2405.15793 ; SWE-smith https://arxiv.org/pdf/2504.21798 |
| Success location | Share of runs where the agent edited the right file or function (fault localization). | Compare files in the diff to the files in the reference fix. | Dissecting the SWE-bench leaderboards https://arxiv.org/html/2506.17208v2 |
| Cost-accuracy Pareto frontier | Plot accuracy against dollar cost. A setup is on the frontier if no other setup is both cheaper and more accurate. HAL also inspects logs for shortcuts (benchmark answers looked up) and catastrophic actions. | Plot resolve rate against cost per task for the two setups. Read logs for shortcuts. | Holistic Agent Leaderboard https://arxiv.org/abs/2510.11977 |

Note from HAL: 21,730 rollouts, 9 models, 9 benchmarks, about $40,000. Higher reasoning effort
reduced accuracy in most runs. Log inspection found agents "searching for the benchmark on
HuggingFace instead of solving a task". This is why "done" must be verified, not read off the
transcript.

## 2. Anthropic on measuring agents and Claude Code

### "Demystifying evals for AI agents" (Jan 2026)
https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents

Vocabulary: task (inputs plus success criteria), trial (one attempt), grader (logic that scores),
transcript/trajectory (the full record: outputs, tool calls, reasoning, intermediate results),
outcome (final environment state).

| Metric | Definition | Compute | 
|---|---|---|
| pass@k | Chance that at least one of k trials succeeds. | k sessions per task. |
| pass^k | Chance that all k trials succeed. Use it where reliability matters. | Same runs, stricter aggregate. |
| Outcome grade | Grade the final state ("grade what the agent produced, not the path it took"). | Run tests, diff review, checklist. |
| Transcript metrics | "number of turns, tool calls, total tokens". | Count prompts, `tool_use` blocks, sum `usage`. |
| Latency | Time to first token, output tokens per second, time to last token. | Per API call, from consecutive timestamps. Session wall time from first to last timestamp. |
| Cost per task and error rates | As named. | Tokens times price; `tool_result.is_error` count over `tool_use` count. |

Guidance: "A good task is one where two domain experts would independently reach the same
pass/fail verdict." Test both where a behavior should occur and where it should not, or "one-sided
evals create one-sided optimization". Watch for saturation.

### "Writing effective tools for AI agents" (2025)
https://www.anthropic.com/engineering/writing-tools-for-agents

"As well as top-level accuracy, we recommend collecting other metrics like the total runtime of
individual tool calls and tasks, the total number of tool calls, the total token consumption, and
tool errors." Use held-out tasks so you do not overfit. Read raw transcripts, since "what agents
omit ... can often be more important than what they include."

### "Measuring AI agent autonomy in practice" (2026)
https://www.anthropic.com/research/measuring-agent-autonomy

| Metric | Definition and number | Compute from transcript |
|---|---|---|
| Auto-approve share | Share of sessions in full auto-approve. ~20% for new users, >40% for experienced. | Permission mode in session metadata, or `claude_code.permission_mode_changed` / `tool_decision.source == config`. |
| Turn duration | Time from when Claude starts work to when it stops. Median ~45 s; p99.9 grew from <25 min to >45 min. | Per turn: last assistant timestamp minus prompt timestamp. |
| Interrupt rate | Share of turns the user stops. 5% (new users) to ~9% (experienced). | Count user records starting `[Request interrupted by user` over turns. |
| Clarification requests | How often Claude stops to ask or to present a choice. "More than twice as often as humans interrupt it." | Count turns that end with a question or an AskUserQuestion tool call and no tool_use after. |

### "How Claude Code is used in practice" (2026)
https://www.anthropic.com/research/claude-code-expertise

| Metric | Definition and number | Compute |
|---|---|---|
| Actions per prompt | Tool actions one prompt sets off. ~10 mean, 5 novice, 12 expert, sometimes >100. | `tool_use` count per turn. |
| Output words per prompt | ~600 novice, ~3,200 expert. | Words in assistant text blocks per turn. |
| Turns per session | ~4. | Count prompts. |
| Decision attribution | Who makes planning decisions (what, approach, done criteria: users ~70%) vs execution decisions (files, code, commands: users ~20%). | LLM-judge or human labels each decision in the transcript. |
| Verified success / partial success / abandoned | Session outcome labels. Verified 15% novice vs 28-33% expert; abandoned 19% vs 5-7%. | Human or judge label per session with the outcome in hand. |

### Claude Code OpenTelemetry (docs)
https://code.claude.com/docs/en/monitoring-usage - see section 0. Gives you accept/reject on
edits, tool result success and duration, tool decision source, cost, tokens, lines, commits, PRs.

## 3. METR: developer speed with AI

### The 2025 RCT
https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/ and
https://arxiv.org/abs/2507.09089

- Design: 16 experienced open-source developers, 246 real issues from their own repositories
  (avg 22k+ stars, 1M+ lines, 5 years of tenure). Each issue randomly assigned AI-allowed or
  AI-disallowed. Tools: Cursor Pro with Claude 3.5/3.7 Sonnet.
- Time: developers self-reported implementation time in a form after each issue; screen recordings
  verified it and were labeled by activity (active coding, prompting AI, waiting on AI, reviewing AI
  output, idle, searching). Post-review time imputed by condition mean when a PR was not merged.
- Done: PR opened, passed repository review, feedback incorporated, merged.
- Estimator: log-linear regression on completion time with the developer's difficulty forecast as a
  covariate. Result: AI allowed took 19% longer.
- Perception: forecast 24% faster before; self-report 20% faster after; measured 19% slower.
- Time reallocation with AI: less active coding and searching; more prompting, waiting, reviewing
  (about 9% of time reviewing and cleaning AI code), and idle.
- Factors with evidence for slowdown: over-optimism, high repo familiarity, large complex repos,
  low AI reliability (<44% of generations accepted), implicit repo context the AI lacks.

Metrics this gives you:

| Metric | Definition | Compute |
|---|---|---|
| Task completion time | Wall clock from start of work to PR merged (or to your "done" gate). | First to last timestamp in the session(s) for the task, plus any review time from git (PR opened to merged). |
| Forecast vs measured speedup | Predicted time saving vs measured. Gap = perception bias. | Ask the person for a forecast before and an estimate after; compare with measured time. |
| Time by activity | Share of the task in prompting, waiting, reviewing, idle. | From transcript: waiting = assistant time; reviewing = gaps between assistant stop and next prompt. |
| Generation acceptance rate | Share of AI outputs kept. | `code_edit_tool.decision` accept/reject, or lines kept at commit vs lines written in the session. |

### METR's Feb 2026 redesign
https://metr.org/blog/2026-02-24-uplift-update/
Problems found in the task-randomized design: 30-50% of developers held back tasks they did not want
to do without AI (selection bias); "some developers reported it was challenging to report
time-spent ... when they used agentic tools" because they multitask while the agent runs; quality of
work (tests, docs) differed by condition; non-compliance and dropout. New directions: shorter
intensive experiments, observational GitHub data, fixed-task assignments, autonomous agent evals,
developer-level randomization. Lesson for a two-setup comparison: fix the task list before you
assign setups, and measure agent wall time and human attention time separately.

## 4. AI Engineer community: evals and observability

### Hamel Husain - error analysis
https://hamel.dev/blog/posts/evals-faq/ and https://hamel.dev/blog/posts/evals-skills/

- "Error analysis is the most important activity in evals." Steps: sample traces, open coding
  (free notes on what went wrong), axial coding (cluster notes into a failure taxonomy), count how
  often each failure mode occurs. Review at least 30 traces yourself; stop when new traces stop
  adding failure modes.
- Use binary pass/fail, not Likert: "binary evaluations force clearer thinking and more consistent
  labeling".
- LLM judge: "focus on achieving high True Positive Rate (TPR) and True Negative Rate (TNR) with
  your judge on a held out labeled test set."
- Multi-step traces: label the "first failure" step, because upstream errors cause downstream ones.
- "If you're passing 100% of your evals, you're likely not challenging your system enough."

Metrics: failure-mode frequency (count per taxonomy label over N traces), first-failure step index,
judge TPR/TNR against human labels. Compute: label each session by hand; store label and step index.

### Shreya Shankar - "Who validates the validators?" (UIST 2024)
https://arxiv.org/abs/2404.12272
Criteria drift: people need criteria to grade outputs, but grading outputs changes the criteria.
"Some criteria appears dependent on the specific LLM outputs observed." So write the "done"
rubric before the run, then re-check it against a sample of outputs and record any change. The
EvalGen interface aligns generated graders with human grades on a subset. Metric: grader-human
agreement on a held-out labeled set.

### Lance Martin / LangChain - run, trace, thread levels
https://www.langchain.com/resources/agent-evals ,
https://docs.langchain.com/langsmith/trajectory-evals ,
https://github.com/langchain-ai/agentevals

- Run level (single step): "Did the agent call the right tool at this step? Did it pass the correct
  arguments?"
- Trace level (one turn): final response correctness, trajectory reasonableness, state changes
  (artifacts or side effects).
- Thread level (multi-turn): intent, outcome, trajectory across the conversation.
- Trajectory = "the exact sequence of messages, including tool calls". Match modes: strict (same
  messages and tool calls in order), unordered (same tool calls any order), subset (no extra
  tools), superset (all reference tools plus extras). LLM-as-judge trajectory without a reference.
Compute: extract the ordered list of `tool_use.name` per session; compare to a reference list, or
judge it.

### swyx - Agent Engineering (2025 keynote)
https://www.latent.space/p/agent
Six elements: Intent, Memory, Planning, Authority, Control flow, Tools. Goals are "verified via
Evals run in Environments". Authority: "Trust but Verify"; "stutter-step agents" that ask before
every action are a failure, so agents need "clever ways of exempting actions from human approval".
Metric this implies: approvals asked per task, and actions per approval.

## 5. LangSmith, Braintrust, OpenTelemetry GenAI conventions

### OpenTelemetry GenAI semantic conventions
https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/gen-ai-agent-spans.md
and https://opentelemetry.io/blog/2026/genai-observability/

Spans: `invoke_agent` (parent), `chat` (each LLM call), `execute_tool` (each tool call),
`create_agent`, `invoke_workflow`, `plan`. Attributes: `gen_ai.usage.input_tokens`,
`gen_ai.usage.output_tokens`, `gen_ai.tool.name`, `gen_ai.tool.call.id`, `gen_ai.agent.name`,
`gen_ai.conversation.id`, `error.type` (low-cardinality error class). Metrics:
`gen_ai.client.operation.duration`, `gen_ai.client.token.usage`. Agent and tool conventions are
still marked provisional; chat and token attributes are stable.

Mapping to a transcript: session = `invoke_agent` span; each `assistant` record with usage = a
`chat` span; each `tool_use` + its `tool_result` = an `execute_tool` span with duration = result
timestamp minus call timestamp and `error.type` from `is_error`.

### Braintrust - agent evaluation
https://www.braintrust.dev/articles/agent-evaluation

| Metric | Definition (as written) |
|---|---|
| Task success rate | "Whether the agent achieved its goal" |
| Tool selection accuracy | "Whether the agent picked the right tool for each step" |
| Parameter correctness | "Whether the tool arguments were valid and properly constructed" |
| Step efficiency | "Whether the agent avoided unnecessary or redundant actions" |
| Safety and compliance | "Whether the agent stayed within policy boundaries" |
| Cost | "Tokens and API calls consumed per task" |
| Latency | "Time from input to task completion" |
| Recovery and resilience | "Whether the agent handled tool failures and adapted" |

Run multiple trials per task for stable pass rates. Grade end to end and at step level.

### LangSmith
Agent evals at run, trace, thread level (section 4). Also tracks latency, error rate, cost, and
routes human feedback. Pairwise (B vs A) comparison is a first-class evaluator: give a judge both
outputs for the same task and ask which is better.

### Human handoffs
The observability vendors (Arize, Braintrust, Confident AI) count "handoff errors" and human
handoffs as execution signals: https://arize.com/guides/ai-agent-handbook/agent-observability/ .
Claude Code gives you the same signal directly: `tool_decision.source` in (user_permanent,
user_temporary, user_abort, user_reject), interrupts, and AskUserQuestion / `ticket wait` calls.

## 6. DORA-style delivery metrics applied to agents

Official definitions: https://dora.dev/guides/dora-metrics-four-keys/
2025 report: https://dora.dev/research/2025/dora-report/ ; summaries
https://redmonk.com/rstephens/2025/12/18/dora2025/ and
https://www.faros.ai/blog/key-takeaways-from-the-dora-report-2025

| Metric | Definition | Compute from git / board |
|---|---|---|
| Change lead time | "The amount of time it takes for a change to go from committed to version control to deployed in production." For an agent comparison: ticket start to ticket done (or first commit to merge). | Ticket `in-progress` timestamp to `done` timestamp; or first commit time to merge commit time. |
| Deployment frequency | "The number of deployments over a given period." For agents: tickets done, or merged commits, per hour of session. | Count commits / merges per session hour. |
| Change failure rate | "The ratio of deployments that require immediate intervention following a deployment." For agents: share of tickets whose verification (blind verify, tests, review) failed and needed a fix. | Tickets with a proof-fix round / tickets done. From git: commits later fixed or reverted within N days / commits. |
| Failed deployment recovery time | "The time it takes to recover from a deployment that fails and requires immediate intervention." | Time from failing verification to green fix commit. |
| Deployment rework rate | "The ratio of deployments that are unplanned but happen as a result of an incident in production." For agents: unplanned fix commits / all commits. | Commits whose subject says fix/revert/hotfix that touch files changed in the last N commits, over all commits. |

2025 finding: AI adoption raised throughput but is "associated with increasing instability".
Faros telemetry: +98% PRs merged per developer, incidents per PR +242.7%, PR review time +441%.
Lesson: speed metrics alone will flatter the bare setup; you must pair them with a stability
metric.

## 7. Recommended set for a fair A/B comparison (10 metrics)

Fix the task list first. Same tasks, same repository state, same model, k trials each (k >= 3).

1. **Task success rate (verified)** - a task is done only when an independent gate passes: the
   task's tests plus a blind reviewer who never saw the run. Report pass@1 and pass^k.
   (SWE-bench, Anthropic evals, Braintrust.)
2. **Change failure / rework rate** - share of "done" tasks that needed a later fix commit or
   failed the blind gate. Computed from git and the board. (DORA.)
3. **Cost per verified task** - tokens by type times price, divided by verified successes, so a
   failed run still counts in the numerator. (SWE-agent, HAL, Anthropic.)
4. **Wall-clock time per task** - first to last transcript timestamp, plus verification time.
   (METR, Braintrust latency.)
5. **Human attention time** - time in gaps between an assistant stop and the next prompt, plus
   time spent on approvals. Report separately from wall clock. (METR 2026 redesign.)
6. **Interventions per task** - prompts after the first, interrupts, denials
   (`tool_decision.source` user_*), and clarification requests. (Anthropic autonomy study,
   Claude Code OTel, swyx.)
7. **Tool calls per task and tool error rate** - `tool_use` count; `tool_result.is_error` over
   `tool_use`. (SWE-agent steps, Anthropic tools post, OTel `error.type`.)
8. **Verification coverage** - share of tasks where tests ran green in-session and a review
   record exists. This is the metric that shows whether one setup skipped checks. (Harness
   agreement, DORA stability, HAL shortcut inspection.)
9. **Diff size and churn** - lines added and removed at the final commit, and lines written in
   session that did not survive to the commit. (Claude Code `lines_of_code.count`, METR
   acceptance rate.)
10. **Failure-mode counts** - open then axial coding of every failed trace, first-failure step
    recorded. Report the count per failure mode for each setup. (Hamel Husain.)

Optional: pairwise judge preference on the final diff (LangSmith pairwise), and a
cost-accuracy plot with both setups as points (HAL).

## 8. Traps that make the comparison misleading

1. **Task size and difficulty mismatch.** METR's effect flipped sign with repo size, familiarity
   and task scope. HAL found more reasoning effort lowered accuracy on many tasks. Fix: the same
   task list for both setups, chosen before assignment, with a difficulty forecast per task, and
   report per-task, not only the mean. Do not let the agent pick or reshape the task.
2. **What counts as "done".** A transcript that says "done" is not done (HAL shortcut runs,
   Anthropic's "grade what the agent produced, not the path it took", METR's "merged" gate).
   Fix: one written done-gate before the run, applied by someone who did not see the run
   (criteria drift, Shankar), the same gate for both setups.
3. **Verification skipped in one setup.** The bare setup can look faster and cheaper because it
   never ran the checks the harness makes mandatory; DORA shows exactly this pattern (throughput up,
   instability up). Fix: charge every task the same verification cost and time, whether the setup
   ran it or you ran it after; report verification coverage and rework rate next to speed.
4. **Self-report and small samples.** METR's developers reported a 20% speedup while measured
   19% slower; single trials hide variance. Fix: measure time from timestamps, run k trials,
   report intervals.
