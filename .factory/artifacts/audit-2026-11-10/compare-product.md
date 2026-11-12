# Product comparison: docker-manged-agent (A) and managed-madhoob-software (B)

Date of the audit: 2026-11-12. Judge: one neutral agent. Read-only.

- A: `/Users/alihussain/Documents/Projects/docker-manged-agent`, commit `75a29b6`. Built with the agent harness.
- B: `/Users/alihussain/Documents/Projects/managed-madhoob-software`, commit `8e2ab0a`. Built with plain Claude Code.

The scores are for the product only. Harness files (`.factory/`, `AGENTS.md`, `.githooks/`,
`.claude/`, `.codex`, `.cursor`, `.opencode`) got no points and lost no points. One exception is
named in criterion 9: the content of the decision record is a product record, also when a tool
wrote it.

## Method

- Each repo was cloned with `git clone` to `/tmp/audit-cmp/`. All builds and tests ran there, under `nice`.
- The temp folder was deleted at the end. `git status` of both repos is the same as at the start.
- One deviation: I ran `python3 evals/guard/test_guard.py` one time in the original B checkout, to
  compare it with the clone. It changed no file in the repo (`git status` clean after it).
- Two GET requests went to public addresses of the owner: `https://forge.beyon-apps.com/healthz`
  and the public GitHub pages of the B releases. No token was sent.
- No secret value was read or printed.

Skipped:

- Each step that needs AWS credentials, a cluster, a model key or a deploy.
- B `evals/deploy/test_deploy_local.py` (starts a registry container and builds images).
- B live safety evals and benchmark tasks (cost money, need the model key).
- A eval suites and golden tasks in the cluster.
- A start of either product on this machine.

## Step 1 - What each project is

### A: Forge

Goal: a platform on AWS that turns one request into a built app or a new Docker Agent agent. A team
of agents works in isolated pods, and a fixed deploy gate deploys the result after the user says yes.

Main components:

- `cli/` - one Go module: the `forge` CLI, the Forge API server (GitHub sign-in, tokens, users,
  budgets, web dashboard, remote MCP), the run logic, a stdio MCP server, the SSM tunnel.
- `platform/` - one Helm chart (LiteLLM, Envoy egress proxy, Kyverno policies, Postgres, Langfuse,
  ClickHouse, backup, CI controller, run queue, audit uploader), the deploy gate, tool intake.
- `agents/` - the worker team and the dispatcher (Docker Agent YAML, instructions, policy hooks, evals).
- `infra/` - OpenTofu: one EC2 node with k3s and gVisor, ALB, IAM, S3, KMS, CloudTrail.
- `skills/` - 12 third-party skills, taken in through an audit (`tools.lock`). Not counted as own code.

Stack: Go 1.27, Python 3 (standard library for most parts), Helm, k3s, gVisor, Kyverno, OpenTofu,
LiteLLM, Bedrock, Docker Agent 1.152.

Lines (tracked files, without harness files, lockfiles, symlinks and the 28,022 lines of vendored skills):

| Language | Product | Tests and evals |
| --- | --- | --- |
| Go | 15,552 | 8,181 |
| Python | 5,802 | 4,878 |
| YAML (chart, agents) | 6,313 | 38 |
| HCL | 2,563 | 492 |
| Shell | 1,376 | 170 |
| JS, HTML, CSS | 902 | 91 |
| Markdown | 2,756 | 45 |
| Code total (Go, Python, HCL, Shell, JS) | 25,716 | 13,785 |

Commits: 322 (228 work commits, 94 automatic `board:` commits). First: 2026-11-09 20:05. Last:
2026-11-12 09:46 (a board commit; the last work commit is 2026-11-11 22:25).

### B: Madhoob Harness

Goal: a harness on Docker Agent that the user starts with one command. From one prompt it builds a
new agent or a working app, and on request it pushes the app to GitHub and deploys it to AWS Lambda.

Main components:

- `bin/` - the launcher (`madhoob`, bash), credentials helper, init, cost report (Python).
- `hooks/` - the tool guard (`guard.py`), output redaction, run tracking. Rules in `policies/levels.yaml`.
- `agents/` - one team of six agents (YAML and instructions).
- `skills/` - seven own skills with scripts: build-app, build-agent, browser-verify, security-scan,
  publish-github, deploy-aws (OpenTofu module), audit-tool.
- `deploy/` - OpenTofu: AWS bootstrap (boundary, Roles Anywhere, CA) and an EC2 agent host.
- `cli/` - a small Go CLI that starts the harness container. `Dockerfile`, `.goreleaser.yaml`.
- `evals/` - guard tests, safety evals, credentials tests, benchmark tasks.

Stack: Python 3, bash, Go 1.x (thin CLI), OpenTofu, Docker, Docker Agent 1.152, OpenRouter models,
AWS Lambda and Aurora Serverless v2.

Lines (tracked files, without `.claude/`, and without one 2,888-line certificate bundle):

| Language | Product | Tests and evals |
| --- | --- | --- |
| Python (with the Python files in `bin/`) | about 2,900 | 2,195 |
| Shell (with the bash launcher) | about 1,900 | 93 |
| HCL | 1,760 | 151 |
| Go | 451 | 226 |
| YAML | 763 | 72 |
| Markdown | 2,169 | 0 |
| Code total | 7,164 | 2,665 |

Commits: 71. First: 2026-11-09 21:01. Last: 2026-11-11 21:15.

### How similar are the goals

Same:

- Both build apps and Docker Agent agents from one prompt, with a team of agents.
- Both deploy the result to the same AWS account, with guardrails that work with no person present.
- Both have tool-call policy hooks, cost tracking, evals, a blind verifier and a tool audit.
- Both used a Jira-like tracker as the proof task.

Different:

- A is a multi-user server platform. Runs are pods in a cluster. The client is thin. It has an API,
  sign-in, budgets for each user, a dashboard and an own CI.
- B is a tool that runs on the user's machine (or in one container, or on one EC2 host). It has no
  server, no user accounts and no CI.
- A took the isolation path (gVisor, network policy) on day 1. B decided "no sandbox on the laptop"
  and uses a text guard. That was a product decision of the owner (B `memory.md`, 2026-11-09).
- A is 3.6 times larger in code and has 4.5 times more commits. A also worked about 12 hours longer.

Limit of the comparison: the two are the same idea at two sizes. A higher score for A in
operability or architecture is partly a result of the larger scope that the owner approved for A.
The scores below judge each product against its own goal, with one bar.

## Step 2 - Scores

5 = acceptable for a first week. 8 = I would ship it. 10 is rare.

### 1. Completeness against its own goal - A 8, B 7

A: 38 tickets are in `.factory/tickets/done`, 4 are in progress (live chat with a build, F027-F029,
B014), and the EKS move (M8) is not started. The blind check of milestone 9
(`.factory/artifacts/verify-M9.md`) holds for 9 of 11 lines, and 2 need the user. The API is live:
`GET https://forge.beyon-apps.com/healthz` gave 200 and a call with no token gave 401. Some milestone
files still show open check boxes for tickets that are done.

B: the phase 0 acceptance list in `docs/requirements.md` is met: path B tasks pass 9 of 9, path A
agents pass 7 of 8 because their own evals are flaky (`docs/report.md`). The AWS deploy of an agent
passed live. The deploy of an app with a database was blocked by a VPC quota, and `docs/report.md`
still lists the Aurora path and `d-notes-deploy` as "still to test live". Windows is not tested on
a real machine.

### 2. It runs - A 7, B 7

A, in the clone: `go build ./...` exit 0, `go vet` clean, `gofmt -l` empty, `go test -p 2 ./...`
passes in 8 packages. The Python suites of `npm test` pass (13, 11, 32, 15, 13, 33 and 18 tests, 3
skipped). `tofu test` in `infra/aws-single` passes 16 of 16, `helm lint` passes, and `helm template`
gives 122 objects. The gate tests (`platform/gate/tests`, 61 tests) pass only after I added `pytest`,
`python-hcl2` and `boto3` by hand. No file declares them for a developer machine. I did not start
the product: it needs the AWS cluster.

B, in the clone: `go build`, `go vet` and `go test` pass. `test_eval_summary.py` 8 of 8,
`test_creds.py` 33 of 33, `check_boundary.py` 89 of 89, module `tofu test` 6 of 6, `tofu validate`
of both stacks passes. `evals/guard/test_guard.py` gives 314 of 321 in a clone under `/tmp` and 321
of 321 in the owner's checkout: the result depends on where the repo is. One eval-summary test reads
a file below `~/madhoob/projects/`. I did not start the product: it needs Docker Agent and a model key.
There is one documented start command.

### 3. Code quality - A 7, B 6

A: I read 14 files (`cli/runs/runs.go`, `cli/api/server.go`, `users.go`, `web.go`,
`cli/cmd/forge/main.go`, `platform/gate/gate.py`, `platform/queue/run_queue.py`,
`agents/worker/hooks/policy.py`, `policy.json`, `worker.yaml`, `cli/runs/session_driver.py`,
`infra/aws-single/alb.tf`, `platform/ci/checks.sh`, `platform/scripts/rebuild.sh`). The Go code is
idiomatic, with wrapped errors and comments that give the reason. The largest Go file has 755 lines.
Weak points: `gate.py` has 1,105 lines, the CLI parses arguments by hand with a global `viaSSM`, the
header of `worker.yaml` is stale, and 219 code lines name ticket ids (F023, B012), which mean nothing
without the board.

B: I read 13 files (`hooks/guard.py`, `track.py`, `transform_output.py`, `bin/madhoob`,
`bin/madhoob-creds`, `cli/run.go`, `cli/main.go`, `skills/deploy-aws/scripts/deploy.sh`,
`module/main.tf`, `agents/madhoob.yaml`, `evals/run_all.sh`, `evals/safety/run_safety.py`,
`Dockerfile`). The small files are clear and the comments are honest. But `guard.py` is one file of
1,489 lines with a hand-written shell analyzer and one very long rule function of regular
expressions. The launcher is 254 lines of bash that calls Python inline. Lines are long (120 or more).

### 4. Architecture and structure - A 8, B 7

A: clear borders. `cli/runs` is the one run library, and the CLI, the API and the MCP server all call
it. Chart files are symlinks to the one source file, so nothing is copied. Policy is data
(`policy.json`), infra is a module plus thin live stacks. The cost: many moving parts for week 1
(k3s, Kyverno, LiteLLM, Langfuse, ClickHouse, an own CI controller) on one node.

B: small and right for its goal: launcher, hooks, skills, a policy file, two OpenTofu stacks, a thin
CLI over one image. Config is separate from code (`policies/levels.yaml`, model prices in YAML). The
weak point is structural: the main safety layer is a text check of commands, and the docs say so.

### 5. Tests - A 8, B 7

A: 198 Go test functions with fake Kubernetes clients and HTTP servers, coverage from 27% (`tunnel`)
to 90% (`dispatcher`), 78% for the API. About 200 Python unit tests, 61 gate tests, 16 OpenTofu tests
with a mock provider, plus agent evals and golden tasks that run in the cluster. One test cannot fail
(`test/smoke.test.mjs` checks `1 + 1 = 2`), and 3 tests skip with no database or no helm.

B: 321 guard cases, 73 replay attack calls, 89 boundary cases, 33 credentials tests with fake AWS and
GitHub, 6 OpenTofu tests, 12 Go tests, and live benchmark tasks with fixed checks. The safety tests
prove the main risk of the product well. Weak points: own test runners in place of a framework, tests
that depend on the checkout path and on files in the home folder, and no automatic run of the tests.

### 6. Security - A 8, B 6

A: no secret in git (gitleaks over 318 commits: 1 finding, a fake key in an eval fixture).
`.factory/credentials.md` exists, is ignored and is not tracked. Runs are gVisor pods with
default-deny network, an egress proxy and Kyverno rules. Images are pinned by digest, pip installs
use hashes, the worker image is signed. The API has GitHub org sign-in, a CSRF check, a strict CSP,
and an audit that fails closed. Open, by its own record: the node has a public IPv4 and only the
security group blocks its ports, host-network pods share the node role, there is no WAF.

B: no secret in git (gitleaks over 69 commits: 4 findings, all fake keys in `evals/guard/test_guard.py`).
`.env` exists, is ignored, is not tracked, has mode 600, and `.dockerignore` keeps it out of the image.
Good parts: a permission boundary with 89 offline cases, 1-hour credentials, GitHub tokens for one
repo, tool versions with checksums. Weak parts: the agents run with no sandbox, and the CLI mounts
the Docker socket into the container where they run (`cli/run.go` line 104). The guard reads text
only and lets the agent write below `/tmp`. The base image is pinned by tag, not by digest.

### 7. Operability - A 8, B 6

A: Helm install, upgrade and uninstall are documented. A nightly backup of Postgres and ClickHouse,
a rebuild script and a recorded rebuild drill exist. `forge app rollback` deploys an older version
through the gate. `/healthz` checks the database. Each run has an audit log in a locked bucket. CI
runs in the cluster. Weak: one node is a single point of failure, and image tags are pinned by hand.

B: release through GoReleaser, Homebrew and Scoop, `madhoob doctor`, `madhoob destroy`, run logs
with cost per agent, and an hourly S3 backup with restore for the EC2 host. Missing: a rollback for
a deployed app, any CI, and health checks other than the wait loop after a deploy.

### 8. Documentation - A 6, B 8

A: the root `README.md` is the harness template. It does not say what Forge is or how to start. A new
person must find `platform/README.md` (1,117 lines), `cli/README.md` (750) and `infra/README.md`
(281) alone. Those three are detailed and true: 5 of 5 claims held (build command, offline infra
checks, the command list against `main.go`, the Kyverno gVisor policy, the backup job).

B: one `README.md` takes a new person from the goal to install, run, test, the security model and
the limits. The limits section is honest ("Not a sandbox"). 4 of 5 claims held (89 boundary cases,
the seven skills, the start, stop and status commands, the fixed port range). One did not: the Cost
section says 90 minutes per session, and `agents/madhoob.yaml` says `max_time: 150m`.

### 9. Maintainability and record - A 8, B 6

A: 222 of 228 work commits start with a ticket id and say one thing. About 130 live decisions have
a date and a reason (`.factory/memory.md`). Each ticket has "Done when" lines, each milestone has
parked findings, and 167 proof files exist. The cost: 94 `board:` commits add noise, and product code
points at `.factory/` paths in 16 places. This record is harness output, but its content is product
knowledge, so it counts here.

B: 71 commits with clear but very long subjects, and some large commits. `memory.md` holds dated
decisions and verified facts, and it says which decision replaces which. Plans are in `docs/`. There
is no ticket list and no list of open defects other than a paragraph in `docs/report.md`. The smaller
code base is easier to change, except `guard.py`.

### 10. Robustness - A 7, B 6

A: the policy hook and the audit fail closed, the budget check and the submit run under one lock, a
stalled model stream gets one retry, runs are cleaned up with their keys. Known defects in its own
record: a hung tool call blocked a run for 25 minutes, `forge agent remove` returns too early, and
the restore script of the built app fails on macOS.

B: scripts use `set -euo pipefail`, give clear errors (the `VpcLimitExceeded` message), clean temp
folders with traps, and wait for the health path after a deploy. Models have fallbacks. Weak: the
guard result changes with the install path, the track hook hides its own errors by design, and the
path A evals are flaky.

## Step 3 - Verdict

| # | Criterion | A | B |
| --- | --- | --- | --- |
| 1 | Completeness | 8 | 7 |
| 2 | It runs | 7 | 7 |
| 3 | Code quality | 7 | 6 |
| 4 | Architecture | 8 | 7 |
| 5 | Tests | 8 | 7 |
| 6 | Security | 8 | 6 |
| 7 | Operability | 8 | 6 |
| 8 | Documentation | 6 | 8 |
| 9 | Maintainability and record | 8 | 6 |
| 10 | Robustness | 7 | 6 |
|  | Total | 75 | 66 |

### Where A is clearly better

- Security by isolation: sandboxed pods, network rules, signed and digest-pinned images.
- Operability: backup, rebuild drill, app rollback, health check, own CI.
- The record: decisions with reasons, tickets with pass or fail lines, proof files, parked defects.
- Test volume and structure in a standard framework.

### Where B is clearly better

- Documentation: one README that a new person can follow. A has no product README at the root.
- Simplicity: 7,164 lines do the core job. A new person can read all of B in one day.
- Install for a user: `brew install`, then one command.
- Depth of the safety tests for its one guard (321 cases and 73 replay attacks).

### Where they are equal

- Both build, and both pass their offline tests in a clean clone, with small gaps on each side.
- Both keep secrets out of git.
- Both are honest about their limits in their own documents.

### Three biggest risks in A

1. One EC2 node carries everything. Its ports are closed only by the security group, and
   host-network pods share the node role.
2. Size and complexity after 3 days: about 26,000 lines and more than 10 services. One owner must
   keep all of it in a working state.
3. The entry for a new person is weak: no product README at the root, test dependencies of the gate
   that no file declares, and code comments that need the ticket board.

### Three biggest risks in B

1. No real isolation. Autonomous agents run with the Docker socket, and the only barrier is a text
   guard that a program can get past. The README says this.
2. The guard is one 1,489-line file of hand-written shell parsing. Its tests give a different result
   in another folder. Each new rule can break an old one.
3. No CI and no defect list. Nothing runs the tests after a change, the database deploy path is not
   proved live, and Windows is not tested.

### What each would add to the other

- B gives A: a root README in the B style, the honest "Limits" section, the one-command install, and
  the large table of guard attack cases for the A policy hook (134 lines, simple patterns).
- A gives B: a sandbox for the agents, digest pins, a CI that runs the offline suites, an app
  rollback, a ticket list with parked defects, and tests in a standard framework that do not depend
  on the path.

### Confidence

Medium. The offline evidence is strong: I ran each offline suite of both projects and read 27 source
files. The live evidence is weak: I did not start either product, I ran no agent build, and I could
not check the AWS state behind the claims. For live behavior I rely on each project's own reports
and on two public HTTP probes. A 9-point gap is clear in security, operability and record, and it is
within doubt for criteria 2, 3, 5 and 10. The two products also differ in scope, so the result says
more about the product each process made than about the process alone: one run of each is not a
controlled test.
