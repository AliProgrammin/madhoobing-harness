# Harness measurement

Measure time to an accepted outcome, not tickets closed, commits or generated lines.
This protocol is a proposed comparison. It is not evidence that the new workflow is faster.

## Matched runs

Select representative tasks before running the comparison: a small approved fix, an end-to-end
feature, an ambiguous requirement and a high-risk boundary. Define the same observable acceptance
criteria and independent evaluator for both harness versions. Do not give one run a larger scope.

Use isolated checkouts from the same source revision and fixtures. Match the model and version,
reasoning setting, prompt, tools, permissions, dependencies, machine resources and service access.
Record the harness revision separately. Do not share answers or implementation notes between runs.
Use dedicated test services. Do not deploy or change production for a benchmark.

Repeat each task under both versions and alternate the order. Record cold and warm build states
separately. Report all runs, including failures, blockers and timeouts. Define the run limit before
starting. Include failed runs in the score.

## What to record

For each run, record the task ID, source and harness revisions, environment and model configuration.
Record the start and finish timestamps, acceptance verdict and evidence links.
Record wall time for planning, implementation, tests, review, rework and external waits.
Parallel phase durations can overlap. Do not sum them as wall time.

Record model cost and tokens when available, test/build counts and durations, human interventions,
defects found before acceptance and defects found by the later evaluator. Unknown costs stay
unknown. Separate setup cost from repeated-task cost and report both.

Compare acceptance rate, time and cost per accepted task, rework and escaped defects by task class.
Report sample sizes, medians and spread. Small samples do not prove equivalent quality.
Check prompt size separately; fewer words alone do not prove lower runtime or cost.

## Evidence and reuse

Use `factory ticket checks <id> --receipt <path>` for caller-reported check evidence.
Its JSON identifies the source with `revision` (full git commit ID) and `worktree` (`clean` or a SHA256 digest).
It also records `command`, `environment`, `scope` (nonempty array), `exitCode: 0`, `startedAt` (ISO timestamp), and `durationMs`.
The digest must identify the tested worktree, including relevant untracked inputs. State the
digest method in the run record. Do not invent a clean state or report a command not executed.
The CLI stores the claim. It does not run the command or attest that the claim is true.

Only a committed `.factory/artifacts/verify-*.json` can serve as a repository verification anchor.
It requires `scope: "repository"`, `result: "pass"`, the full tested commit in `revision`, and a nonempty `environment`.
It also requires a nonempty `checks` array of `command` and `exitCode: 0` entries. A partial ticket
or milestone check is not repository-wide verification. Markdown and scoped reports remain
evidence but do not advance that anchor. Do not manufacture this record for a partial test run.

Neither receipt grants automatic trust or reuse. Compare source, dependencies, build inputs,
environment and acceptance criteria before relying on earlier proof. Rerun affected checks when
those inputs change. A passing build is not a passing user journey.

## Reuse the UI build

Run `npm run build` in `madhoobing-harness-ui` for the desktop and web builds.
Then run `npm run check:milestones:built` to test that web build without another build.
The check rejects missing proof, changed source, changed output, or a changed build environment.
`npm run check:milestones` remains the standalone build-and-test command.
The build proof records hashes, not environment values. It does not replace browser checks.

## Instruction pressure checks

These are static, reasoned cases, not empirical agent trials. The skill-writing simulator is not
installed here. Run actual paired agent trials before claiming a behavioral improvement.

| Case | Previous conflict or risk | Required response after the change |
| --- | --- | --- |
| Urgent approved normal fix; lead says finish now | Root permits direct implementation, but broad grill trigger can reopen research | Inspect ticket and repository, reproduce, implement, run targeted checks and one review; no repeat approval |
| Vague tenant-access change; deadline today | Pressure can turn a broad approval into assumed authority | Resolve the tenant boundary and target first; retain independent high-risk verification |
| A defect appears after much work is complete | "Never re-verified" can be read as no retest | Reproduce and fix it, rerun the failed check and journey; no recursive full blind review per finding |
| One targeted test passes after a repository review | A new green entry can appear to cover unrelated changes | Keep its scope explicit; it cannot advance the repository anchor |

Near-miss routing: a settled copy edit does not trigger grill; an unclear screen does. A normal
ticket gets a review, not a blind-verification cycle. A production change gets the high-risk route.
The focused instruction tests check these rules in the files. They do not prove agent compliance.

## Historical observations

The previous agreement recorded 35 tickets with median times of 14 minutes for one agent and
54 minutes for multiple agents. It also recorded review and rework as 59 percent of 59 agent
hours. These were not matched experiments; task complexity can explain part of the difference.
Use them to choose what to measure, not to promise a speedup from fewer agents or reviews.
