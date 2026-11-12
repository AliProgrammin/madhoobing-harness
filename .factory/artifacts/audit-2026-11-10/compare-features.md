# Feature comparison against the brief: Forge (A) and Madhoob Harness (B)

Date: 2026-11-12. All times are local (+03:00). Read-only work.

- **A** = `/Users/alihussain/Documents/Projects/docker-manged-agent`, product "Forge", built with the agent harness. Last work commit `a46f27d`, 11-12 10:40.
- **B** = `/Users/alihussain/Documents/Projects/managed-madhoob-software`, product "Madhoob Harness", built with plain Claude Code. Last commit `e3a7b50`, 11-12 11:19.

This report builds on `compare-product.md` (scores, test runs) and `compare-process.md` (time, tokens, owner effort). It does not repeat their numbers. Both projects moved after those reports: A closed its live proofs for chat with a running build, and B released v0.1.4.

## 0. Method and limits

- Sources: the session transcripts (JSONL, read line by line), the two memory files, the README and doc files, the ticket board of A, and `git log`.
- I started neither product. I ran no build, no test and no deploy. One GET request went to `https://forge.beyon-apps.com/healthz` and gave 200.
- "Works live" means: the project's own record shows a live proof on AWS, and I found no later record against it. I did not repeat the proof.
- "Works locally" means: proved on the Mac or in a test, not on AWS.
- No secret value was read or printed. No file changed in A or B.

## 1. The brief

### 1.1 The first message (538 words, the same in A and B)

A got it on 11-09 at 20:06. B got it at 20:06 in its real session (two earlier tries failed).

> "i want to build a solution that is agentic fully, and i can run it in k8s , k3s , it can run locally in my machine, and it can run on managed cloud like aws, azure, even gcp, and even on prem , the solution will have a very optimized way of building agents / systems, and it will store files that u want it to store or connect to systems that i can connect the system to other systems via cli or mcp, or connectors like composio or something like that, if there is a cli that exists it will check it and audit it , and i can install skills (that have scripts) not just skill.md and it can work with files articafacts and it also can do everyhitng in 1 place , a usecase example could be , i need to build a jira clone so i will go talk ot this give him access to jira api and it will start pulling what it needs and maybe it iwll run playwright headless such that it can check and audit and understand how jira works and look and feel and then implment a clone for it set it up and deploy it the best way possible that is serverless or small server that is enough for the usage but at the same time most optimized architecure and security and deploy it in aws such that users can use it and it has backups and if there is something goes wrong not all the systems go down, and the data has backups and things like that, and everything is secure there is a secret manager for solutions like it will ask the user for api key or something u paste it in a secure place with the chat or something like its own ocmpnent not the same input filed that u talk to it, and the agent is secure and sandboxed and there is some gurdrials with differnet enforcement levels like secrets don't go into the code, and so on , the code is stored in git and tracked  and db and all the best parcitces  and securite, and things are isolated and so on , i wnat to use docker agents https://docs.docker.com/ai/docker-agent/ , and i want to build this with docker and ai https://docs.docker.com/ai/governance/  , i wnat best parcitices for everything even the things i did not mention, also a preview of the solution or the agent being built and so on , it should allow deployment in vps or anywhere basically, i want this platfrom to give everyone freedom but  it will flaag if there is something not secure, and if there is something not secure and an incedint actaully happens it will not affect the business or the other parts of the solution, lets draft a plan , and i want to build an agent first that runs on aws, with kubernates k8s and k9, for me and i can run a command it will start the docker agent that does the thing for me, later we can build frontend and the thing, for now lets draft a plan and how we are going to handle everything and evals and agent tracking"

### 1.2 The requirements, in the owner's words

| # | Requirement |
|---|---|
| R1 | "a solution that is agentic fully" |
| R2 | "i can run it in k8s , k3s , it can run locally in my machine, and it can run on managed cloud like aws, azure, even gcp, and even on prem" |
| R3 | "a very optimized way of building agents / systems" |
| R4 | "it will store files that u want it to store" and "it can work with files articafacts" |
| R5 | "connect the system to other systems via cli or mcp, or connectors like composio" |
| R6 | "if there is a cli that exists it will check it and audit it" |
| R7 | "i can install skills (that have scripts) not just skill.md" |
| R8 | "it also can do everyhitng in 1 place" |
| R9 | Jira example: "give him access to jira api ... run playwright headless such that it can check and audit and understand how jira works and look and feel and then implment a clone" |
| R10 | "deploy it the best way possible that is serverless or small server that is enough for the usage ... deploy it in aws such that users can use it" |
| R11 | "it has backups and if there is something goes wrong not all the systems go down, and the data has backups" |
| R12 | "there is a secret manager ... u paste it in a secure place ... its own ocmpnent not the same input filed that u talk to it" |
| R13 | "the agent is secure and sandboxed" |
| R14 | "gurdrials with differnet enforcement levels like secrets don't go into the code" |
| R15 | "the code is stored in git and tracked and db and all the best parcitces" |
| R16 | "things are isolated" |
| R17 | "i wnat to use docker agents" and "build this with docker and ai" (Docker AI Governance) |
| R18 | "best parcitices for everything even the things i did not mention" |
| R19 | "a preview of the solution or the agent being built" |
| R20 | "it should allow deployment in vps or anywhere basically" |
| R21 | "give everyone freedom but it will flaag if there is something not secure" |
| R22 | "if ... an incedint actaully happens it will not affect the business or the other parts of the solution" |
| R23 | "lets draft a plan" |
| R24 | "build an agent first that runs on aws, with kubernates k8s and k9, for me and i can run a command it will start the docker agent that does the thing for me" |
| R25 | "later we can build frontend" |
| R26 | "how we are going to handle everything and evals and agent tracking" |

### 1.3 Later decisions that changed the scope

"Rec." = the option that the agent marked as recommended in a question dialog.

**The first split came from the same sentence of the owner.** In the two projects he answered the first dialog with almost the same words: A, 20:15: "we use a dockeragent that i can run in my computer that does the job". B, 20:11: "yes i want to build docker agent and rename the hanress and design it as madhoob harness", and 20:17: "i just need to run a thin agent in my computer and it will be able to do the stuff, i don't run a cli i run the docker agent that is madhoob harness". Each agent then asked where the agent must run. The agent of A recommended "Local start, EKS run". The agent of B recommended "Laptop agent, deploys to AWS". The owner took the recommended option each time.

| When | Topic | A | B | Whose choice |
|---|---|---|---|---|
| 11-09 20:16 / 20:18 | Where the agent runs | "Local start, EKS run (Recommended)" | "Laptop agent, deploys to AWS (Recommended)" | The owner took each agent's Rec. The two Rec. were different. |
| 11-09 evening | Sandbox | "gVisor pods (Recommended)" | "gVisor + Kata (Recommended)", then at 20:59 "No sandbox on laptop now" (Rec. was "Light sandbox"). His words: "see these things idon't think we need it for this stage this is the ultimiate goal once we go to eks in aws" | A: agent's Rec. B: the owner, against the Rec. |
| 11-09 evening | Smaller first step | Plan note: "first we start with 1 ec2 instance and it connects tothe agent, then in phase 2 we takeit to this level" (D016) | 20:33: "should we prove it first locally here at my laptop ... what do u htink?" (the plan was rejected 3 times before) | The owner, in both. He cut the first step each time. |
| 11-09 evening | Models | "Gateway, many providers", then 21:05 "for openrouter, use bedrock now for models" (D020) | 20:53: "i don't want to use the best models i want to use openrouter kimik3.1 and thing slike that" | The owner. |
| 11-09 evening | Deploy approval | Plan note: "it is fine for it to approve the deploy, however it should ask me before hand" | 11-11 12:08: "Agent deploys all" (Rec. was "Dev auto, prod needs you"). Later: dev only, prod on request. | The owner. He chose the opposite in A and B. |
| 11-09 evening | Outside AI clients | Plan note: add an MCP "that Claude or ChatGPT Codex can connect to" (D015) | Not asked. | The owner, in A only. |
| 11-10 09:15 | Thin client | "i don't want u to develop in my machine, i want u to develop directly in aws ... i use my computer to only communicate with the main agent" (D024) | Not yet. See 11-11. | The owner. |
| 11-10 09:34 | VPC limit | "Use the default VPC" (Rec. was "Ask AWS for more") | 11-11: quota increase requested; the EC2 host went into the default VPC | Owner in A. Agent in B. |
| 11-10 16:45 / 11-11 12:32 | CI | "i don't want github actions , or anything like that i want something else something i can use" -> CI inside Forge (D084) | "no i don't want github actions or anything like that, i want my solution to work anywhere on any computer" -> no CI at all | The owner said the same thing. The agents answered differently. |
| 11-11 09:52 / 12:01 | No AWS login | "will we have to do like aws login or it will be automatic and smooth experince?" -> sign-in with GitHub, API, dashboard, domain (D085, D086, D095) | "how we can make it build and deploy the solution on aws? without using aws login in my machine?" -> a certificate with IAM Roles Anywhere | The same wish. The agents proposed the designs, the owner approved them. |
| 11-11 12:36 / 18:17 | Build in AWS | (already D024) | "i want to solve the problem of aws login each time in my mac by having this agent that can u n fully there". 18:17: "wait so i can test the development in aws fully nothing in my mac?" -> EC2 host mode | The owner. B reached the A decision of 11-10 one day later. |
| 11-11 13:21 | Install for others | Not asked. | "how we are going to make this easily installed cli? ... is the solution ready to be used for others". 13:30: "it should work in mac and windwos btw" | The owner, in B only. |
| 11-11 14:11 | Models again | "lets move things to grok 4.7 and kimi k3.1 no need to use sol, and sonnet 4.5" (D100) | Kimi K3.1 Pro and DeepSeek Flash stay | The owner. |
| 11-11 18:03 | Notifications | "no need for notifications" (D123) | - | The owner. |
| 11-11 18:20 / 21:05 | Name and look | "this ... needs to be madhoob agent, i think we can makeit a tui and once we select a project or create a project, it will start the docker agent (madhoob agent)" (D128) | "why does it say docker agent? and i want ASCII of Madhoob Agent" | The owner. The same wish in both. |
| 11-11 20:45 / 21:11 | Questions before a build | "check how claude code works and its cli functionaltiy such that we can replicate the same and even better" -> attach, steer, answer questions (F027 to F029) | "i think there should be an ai ask and intergate and questions and make mock before making the solutions?" -> discovery phase with a mock | The owner. |
| 11-11 21:13 | Stop line | "then build everything, stop at the eks move" (D130) | - | The owner. |

Result: the owner's wishes moved to the same place in both projects by 11-11 (build in AWS, no AWS login, no GitHub Actions, the name Madhoob Agent, a project list, questions before a build). The architectures stayed different, because each was fixed on the first evening.

## 2. How each project works

### 2.1 A - Forge

In plain words: Forge is a server in AWS. Your Mac is only a remote control. You talk to one chat agent on the Mac. It sends the work to the server. A team of agents builds the app in a locked box on the server. A fixed checker then tests the result. You say yes. The checker deploys the app.

**Steps**

1. You run `forge login` one time. It opens GitHub. Only members of the `Beyon-TeamAI` org get in. The token goes into the macOS keychain (`cli/apiclient`, `cli/api/github.go`).
2. You run `forge`. A list of your projects and builds opens, with the Madhoob Agent banner (`cli/cmd/forge`, ticket F026, in review).
3. You pick a project or make a new one. `forge chat` starts Docker Agent on the Mac with `agents/dispatcher/dispatcher.yaml`. This chat agent is the dispatcher. It does not build. It calls the Forge tools.
4. The dispatcher submits a run to the Forge API at `https://forge.beyon-apps.com` (`cli/api/server.go`, behind an AWS load balancer).
5. The API makes a namespace `run-<id>` in the k3s cluster on one EC2 server, a model key with a budget (5 USD for a task, 30 USD for a build), and a paused Job (`cli/runs/runs.go`). The run queue starts at most 3 runs at one time (`platform/queue/run_queue.py`).
6. The run pod starts the worker team: 9 agents (root, researcher, architect, builder, infra, qa, security-reviewer, tool-auditor, agent-builder) from `agents/worker/worker.yaml`. They use Grok 4.7 and Kimi K3.1 on Bedrock through the LiteLLM gateway.
7. Each tool call passes the policy hook (`agents/worker/hooks/policy.py`, rules in `policy.json`). Each call goes to an audit log in a locked S3 bucket.
8. While the build runs, you can attach, send a message, stop a turn and answer the lead's questions: `forge attach <id>` or the dashboard (`cli/runs/session_driver.py`, tickets F027 to F029, in review, live proofs dated 11-12).
9. `forge preview <id>` shows the app of the run on `127.0.0.1` on the Mac.
10. The run ends. A helper container copies the git repo of the run to a hand-off volume.
11. An operator runs `forge gate <id> --ssm`. This step needs an AWS login on the operator's machine (decision D111). The gate (`platform/gate/gate.py`) runs the tests, gitleaks, semgrep, checkov, trivy, an image build, a static check of the OpenTofu files and a review of the plan.
12. You say yes: `forge approve <id>`, or the "Approve deploy" button on the dashboard, or a yes to the question that your AI client shows.
13. The operator runs `forge gate <id> --deploy --ssm`. The gate applies the plan (Lambda and DynamoDB), then a smoke test opens the URL and posts a real browser form.
14. Later: `forge run submit --project <name> "<change>"` continues from the deployed code. `forge app rollback <name>` goes back one version through the same gate.

**Boxes and arrows (9 boxes)**

- Boxes: (1) You on the Mac. (2) `forge` CLI with the Madhoob Agent chat. (3) Forge API and dashboard. (4) Run queue. (5) Run pod: worker team in gVisor. (6) Model gateway to Bedrock. (7) Deploy gate. (8) Your app on Lambda and DynamoDB. (9) Records: audit bucket, Langfuse traces, app versions.
- Arrows: You -> CLI: types a request. CLI -> API: submits a run with the GitHub token. API -> Queue: creates the run. Queue -> Run pod: starts it. Run pod -> Gateway: asks the models, inside a budget. Run pod -> Records: writes each tool call. Run pod -> Gate: hands over the git repo. You -> Gate: approves. Gate -> App: checks, deploys, smoke-tests. API -> You: shows the state, the cost and the questions.

**Where it runs.** Mac: only the CLI and the small chat agent. AWS: one EC2 `t4g.xlarge` with k3s (a small Kubernetes) and gVisor, a load balancer with a certificate for `forge.beyon-apps.com`, Secrets Manager, S3 (state, backup, audit, traces, app versions), ECR, KMS, CloudTrail, Bedrock. Built apps: Lambda with a public function URL and DynamoDB, with no VPC.

**How it is kept safe.** Each run is a gVisor pod (a sandbox between the program and the server kernel) with no network except an egress proxy with an allow list. Kyverno (a rule engine of the cluster) refuses a pod that is not sandboxed or not signed. The agent has no AWS key and no cluster token. The deploy role belongs to the gate, not to the agents, and has a permission boundary. Secrets enter with `forge secret set <NAME>` (a hidden prompt, then Secrets Manager). Sign-in is by GitHub org. Each user has a monthly budget.

**Deploy of the platform.** OpenTofu in `infra/` (bootstrap stack, then phase 1 stack), then a node script, a secrets script and `helm upgrade --install forge platform/chart` (`platform/README.md`, "Install"). Image tags are pinned by hand in `values.yaml`.

**Tests.** Go unit tests (198 functions), Python unit tests, 61 gate tests, 16 OpenTofu tests, 19 agent eval cases and 6 golden tasks in the cluster, and a CI that runs inside Forge (`forge ci`). Blind verification ran 6 times.

**Running cost.** Plan figure: about 100 to 135 USD each month for the server (transcript summary, 11-09). The load balancer adds about 20 to 25 USD (`infra/README.md`). The domain cost 16 USD for one year. Models: about 60 USD on 11-10 and about 22 USD for the Jira-lite build (transcript). A user has 50 USD each month by default. I did not see a bill.

**Setup from zero.** An admin AWS login, OpenTofu, helm, kubectl, the AWS CLI with the session plugin, a domain and a GitHub OAuth app. About 10 documented steps in three README files. I found no install package for the `forge` CLI: it is built from source with `npm run build:cli`. On 11-11 the owner got "zsh: command not found: forge".

### 2.2 B - Madhoob Harness

In plain words: Madhoob is one program that you start with one command. It runs the whole agent team on the machine where you start it: your Mac, a container, or one EC2 server. The team plans, builds, tests and reviews. When you ask, it pushes the code to GitHub and deploys the app to AWS with no AWS login.

**Steps**

1. One time: an admin runs `deploy/aws-bootstrap/bootstrap.sh` in AWS CloudShell. It makes the deploy role, its permission boundary, the secrets and a private certificate authority. `issue-cert.sh issue <person>` makes a certificate bundle for each person.
2. One time: `brew install beyon-teamai/tap/madhoob` (or Scoop on Windows), then `madhoob init <bundle>`. The files go to `~/.madhoob`.
3. You run `madhoob notes "Build a notes app with login and deploy it to AWS"`. The Go CLI (`cli/run.go`) starts the container `ghcr.io/beyon-teamai/madhoob`. In it, the launcher `bin/madhoob` gets the OpenRouter key from Secrets Manager and starts Docker Agent with `agents/madhoob.yaml`.
4. Discovery: the root agent asks only what is unclear, in question boxes. For an app with screens it shows a clickable mock on a local port and waits for your yes (`agents/instructions/root.md`, since 11-11). A headless run (`madhoob -x`) asks nothing and writes its assumptions into `PLAN.md`.
5. The team works, with at most 8 hand-offs: architect (plan), builder (code, tests, commits), reviewer (scanners), verifier (a blind test with headless Playwright, from the request only), researcher (web facts). Models: Kimi K3.1 Pro and DeepSeek V4.1 Flash on OpenRouter.
6. Each tool call passes `hooks/guard.py`. The levels block, warn and audit come from `policies/levels.yaml`. `hooks/transform_output.py` removes secret values from tool output. `hooks/track.py` writes each model call and its cost.
7. The app runs on a fixed local port for the project. You open it in the browser.
8. With a deploy: `skills/publish-github/scripts/publish.sh` makes a private repo `Beyon-TeamAI/<project>` and pushes with a 1-hour token for that one repo.
9. `skills/deploy-aws/scripts/deploy.sh dev` builds an arm64 image, pushes it to ECR and applies the OpenTofu module: Lambda with a public function URL and, for data, Aurora Serverless v2 PostgreSQL in a private VPC. The AWS access comes from the certificate, for 1 hour at a time.
10. The verifier tests the live URL. The final answer gives the URL, the repo and the cost. `madhoob report` shows the cost for each agent.
11. Host mode: `madhoob --host <project>` opens the same screen on an EC2 server through AWS Session Manager. The build then runs in AWS, not on the Mac. Each build deploys to dev, and a tunnel brings the app port to the Mac.
12. Later: `madhoob notes "add tags"` changes and deploys again. `madhoob destroy notes` removes the AWS resources.

**Boxes and arrows (8 boxes)**

- Boxes: (1) You. (2) `madhoob` CLI. (3) Harness container, on the Mac or on the EC2 host. (4) Agent team in Docker Agent. (5) Guard and tracking hooks. (6) OpenRouter models. (7) GitHub repo of the project. (8) Your app on Lambda and Aurora.
- Arrows: You -> CLI: types the project and the request. CLI -> Container: starts it, or connects to the host. Container -> Team: runs the root agent. Team -> You: asks questions and shows a mock. Team -> Guard: sends each tool call for a check. Team -> OpenRouter: asks the models. Team -> GitHub: pushes the code. Team -> App: deploys with 1-hour credentials. Team -> You: gives the URL, the repo and the cost.

**Where it runs.** The Mac (Docker Desktop), or one EC2 `t4g.medium` with a small NAT server, with no inbound port. AWS services: IAM Roles Anywhere, Secrets Manager, S3 (state, host backup), ECR, Lambda, Aurora Serverless v2, Session Manager. There is no Kubernetes and no server program of its own.

**How it is kept safe.** There is no sandbox. This was the owner's choice on 11-09. The main barrier is the guard, which reads the text of each command (321 test cases, 73 replayed attack calls). The README says: "Not a sandbox". In AWS, the role `madhoob-deployer` has a permission boundary with 89 offline test cases. Credentials live 1 hour. The CLI mounts the Docker socket into the container (`cli/run.go`), so a program that gets past the guard has much power on that machine.

**Deploy of the harness.** A release: GoReleaser builds the CLI, Homebrew and Scoop carry it, and the image goes to GHCR. v0.1.0 came on 11-11 and v0.1.4 on 11-12. The host pulls a new image when a session starts.

**Tests.** Own Python test runners: guard, credentials, boundary, grading, deploy scripts with a local registry, an OpenTofu module test, a small Go test, live safety evals and 4 benchmark tasks. There is no CI. Blind verification ran 1 time (phase 0). The phase 1 blind check did not run.

**Running cost.** Local mode: 0 USD of AWS for the harness. Host mode: about 37.40 USD each month (`deploy/aws-host/README.md`). A build costs 2 to 5.60 USD of model use (`docs/report.md`). An idle app costs almost nothing: Lambda and Aurora at 0 capacity. The whole build of the harness had used 21.26 USD of OpenRouter by 11-10.

**Setup from zero.** One CloudShell script by an admin, one certificate bundle for each person, Docker Desktop, `brew install`, `madhoob init`. Host mode needs one more OpenTofu stack.

## 3. Feature by feature

States: **live** (works live on AWS by the project's own proof), **local** (works on the Mac or in tests), **partly**, **documented** (written, not proved), **missing**.

| # | Requirement (owner's words) | A - Forge | B - Madhoob Harness | Closer to the brief |
|---|---|---|---|---|
| R1 | "agentic fully" | **Live.** Dispatcher chat plus a team of 9 in a pod. `agents/worker/worker.yaml`. | **Live.** A team of 6. `agents/madhoob.yaml`. | Equal. |
| R2 | "k8s , k3s ... locally in my machine ... aws, azure, even gcp, and even on prem" | **Partly.** k3s on one EC2 is live. EKS is not started (F018). "One Helm chart" for other clouds is a decision (D008), with no proof. Local mode was removed by D024. | **Partly.** The Mac works. A container for any Docker host: the Mac is proved, Windows is not tested on a real machine. EC2 host: the owner's test is open. No Kubernetes. | Split. A for "k8s, k3s". B for "locally in my machine". Neither for Azure, GCP or on-prem. |
| R3 | "very optimized way of building agents / systems" | **Live.** 19 of 19 eval cases, 6 golden tasks, a model test by cost for each passed task (F006, C001). | **Local and live.** 2 app tasks pass 9 of 9. 2 agent tasks pass 7 of 8, with flaky own evals (`docs/report.md`). | A. It measured the models and holds a baseline in CI. |
| R4 | "store files ... work with files articafacts" | **Live.** Each app version (code, image digest, state) in the artifacts bucket. Run reports are kept. | **Live.** A git repo for each project on disk and on GitHub. Run folder with logs. Hourly S3 backup on the host. | Equal. |
| R5 | "connect ... via cli or mcp, or connectors like composio" | **Partly.** Forge is itself an MCP server with 15 tools for Claude Code and Codex (verify-M9, line 4). An MCP gateway is in the chart. No Composio. I did not check that a built app or a worker uses an outside MCP. | **Missing.** No MCP setup and no Composio in `agents/madhoob.yaml`. The audit skill can check an MCP server before use. | A. |
| R6 | "if there is a cli ... it will check it and audit it" | **Live.** `forge tool intake <source>` runs an audit Job in the cluster and writes the verdict to `tools.lock` (F014). | **Local.** Skill `audit-tool` writes a signed report. The guard blocks an install with no report (`unaudited_install`). | Equal. Two real designs. |
| R7 | "install skills (that have scripts)" | **Live.** 12 skills taken in through the audit, with a lock file. | **Local.** 7 own skills, each with scripts. A clone into the skills folder needs an audit. | Equal. |
| R8 | "do everyhitng in 1 place" | **Partly.** One CLI, one dashboard, one MCP. But the gate check and the deploy need an operator with an AWS login (D111). | **Live.** One command builds, pushes and deploys. | B. |
| R9 | The Jira clone example | **Live, smaller.** "Jira-lite" was built by the team and is live on Lambda (F016, run q90wibat, restore drill passed). The Jira API was not used: the ticket says "Jira API access is optional". The line "researches Jira look and feel with headless Playwright" has an open box in the ticket. I could not verify that step. | **Local, smaller.** `b-tracker`, "a Jira-like issue tracker", passes 9 of 9 on the Mac. No Jira API and no study of the real Jira found. A notes app, not the tracker, went live on AWS. | A. Neither did the Jira API part. |
| R10 | "serverless or small server ... deploy it in aws such that users can use it" | **Live.** Lambda and DynamoDB through the gate. | **Live.** Lambda and Aurora Serverless v2. The notes app answered 200 on 11-11 18:06 (transcript). `docs/report.md` still lists the database path as not tested live: the doc is behind. | Equal. B gives a SQL database. A gives a checked plan. |
| R11 | "backups ... not all the systems go down" | **Live.** Point-in-time restore on the app table with a live restore drill, alarms, `forge app rollback`. The platform has a nightly backup and a rebuild drill. One node is a single point of failure for the platform. | **Partly.** Aurora keeps backups for 1 day, with no final snapshot. No rollback of an app. The host has an hourly backup and a restore script. | A. |
| R12 | "secret manager ... its own ocmpnent not the same input filed" | **Live.** `forge secret set <NAME>`: hidden prompt, then Secrets Manager. The owner used it 3 times on 11-11. It is a command, not a part of the chat screen. | **Partly.** Secrets are in Secrets Manager, typed in CloudShell at setup. I found no command for a user to give a new secret for an app. The agent tells the user to use an env file. | A. |
| R13 | "the agent is secure and sandboxed" | **Live.** gVisor pods, no network by default, an egress proxy, signed images. | **Missing** (sandbox). The guard reads text. Owner's choice on 11-09: "No sandbox on laptop now". The plan was a sandbox "once we go to eks in aws". B is now in AWS with no sandbox. | A, clearly. |
| R14 | "gurdrials with differnet enforcement levels like secrets don't go into the code" | **Live.** The policy hook has block and warn rules. The gate has block and warn. Kyverno refuses. Secret scans in the hook and in the gate. | **Local and live.** One file `policies/levels.yaml`: 26 block, 10 warn, 1 audit. The owner can edit it. 321 tests. A secret sweep after each write. | Equal. B has the clearer level file. A has more layers. |
| R15 | "the code is stored in git and tracked" | **Partly.** The run commits in a git repo. The gate keeps each version in S3. I found no push of an app to GitHub. | **Live.** Each project is a private GitHub repo. | B. |
| R16 | "things are isolated" | **Live.** A namespace, a key and a budget for each run. An IAM boundary for apps. | **Partly.** A folder for each project, held by the guard. A VPC and a role with a boundary for each app with data. | A. |
| R17 | "docker agents" and Docker AI Governance | **Live** for Docker Agent 1.152. Governance and Docker Sandboxes are not used: they do not cover cluster pods (D001). | **Live** for Docker Agent 1.152. Docker Sandboxes are not used: the owner asked "it is not opensourcE?". | Equal. Neither uses Docker AI Governance. |
| R18 | "best parcitices ... even the things i did not mention" | Digest pins, signed images, a locked audit log, CI, a rebuild drill. Weak: no product README at the root. | Checksums, 1-hour credentials, boundary tests, an honest "Limits" section. Weak: no CI, the Docker socket in the container. | A. |
| R19 | "a preview of the solution or the agent being built" | **Live.** `forge preview <id>`. Live view of a build in the terminal and the dashboard (in review). | **Local, partly on the host.** A local URL. A clickable mock before the build. The tunnel in host mode. | Equal. B shows a mock before the build. A shows the build while it runs. |
| R20 | "deployment in vps or anywhere" | **Documented.** Apps go to AWS Lambda only. | **Documented.** Apps go to AWS Lambda only. The harness itself runs on any Docker host. | Neither for apps. B for the tool itself. |
| R21 | "freedom but it will flaag if there is something not secure" | **Live.** The gate report shows warnings (for example "public-url") before the owner's yes. | **Local.** Warn level: allow and show. | Equal. |
| R22 | "an incedint ... will not affect the business or the other parts" | **Live.** Sandbox, a budget for each run, a boundary, no deploy key in the agent. | **Partly.** The boundary limits the damage in AWS. On the machine there is no barrier after the guard. | A. |
| R23 | "lets draft a plan" | Done. A plan page with diagrams, approved after 59 minutes. | Done. Approved on the 4th try, after 28 minutes. | Equal. |
| R24 | "an agent first that runs on aws, with kubernates k8s and k9 ... i can run a command it will start the docker agent" | **Live.** k3s on EC2. `forge` starts the Docker Agent chat, and the build runs in the cluster. | **Partly.** An EC2 host with Docker, no Kubernetes. `madhoob --host` starts it. On 11-12 the owner still could not copy text from it. | A. |
| R25 | "later we can build frontend" | A web dashboard exists (F024, F029). It came on day 3, after the owner approved "smooth access". | No frontend. | B kept to "later". A built it early with the owner's yes. |
| R26 | "evals and agent tracking" | **Live.** Evals in CI, Langfuse traces, an audit log for each run, cost for each run and user. | **Local.** Evals with one script, `events.jsonl`, cost for each agent, `madhoob report`. Langfuse files exist in `deploy/langfuse`. I did not check their use. | A. |
| X1 | Not in the brief: users and budgets | Sign-in by GitHub org, a monthly budget for each user, admin commands (F022, F025). | A certificate for each person. No budgets for each person. | A has it. The owner chose "2-5 people" on 11-11. |
| X2 | Not in the brief: deploy approval | Each deploy needs the owner's yes. | The agent deploys dev with no approval. | By the owner's choice in each. |
| X3 | Not in the brief: CI | `forge ci` inside the cluster (F020). | None. | A. |
| X4 | Not in the brief: install package | None found. Build from source. | `brew`, Scoop, zip. | B. |
| X5 | Not in the brief: questions and a mock before the build | The lead can ask questions in a live build (F027). No mock. | Discovery phase with a mock (11-11). | B. |
| X6 | Not in the brief: change and roll back a live app | Follow-up runs from the live code, rollback (F019). | Follow-up run and new deploy. No rollback. | A. |
| X7 | Asked on 11-11: no AWS login | Users: yes (`forge login`). Operators: the gate needs an AWS login. | Yes, for the full path (certificate). | B. |

Count of rows R1 to R26: A is closer in 12, B in 4, equal or split in 10.

## 4. "Is it actually how I want it?"

### 4.1 A - Forge

**Matches the brief well**

- R24, the one item the owner called "first": an agent on AWS with Kubernetes, started by a command.
- R13, R16 and R22: sandbox and isolation are real and live.
- R11 and R12: backups with a restore drill, and a separate secret input.
- R26: evals and tracking.

**Drift**

- Bigger than asked: a multi-user API, a dashboard, a domain, a CI system, live chat with a build. The brief said "later we can build frontend". The owner approved each of these on 11-11.
- Skipped: "it can run locally in my machine" (removed by his own decision D024), Composio, GitHub for app code, EKS, other clouds.
- Smaller than asked: the Jira API study.
- Not as he wants it today: a deploy still needs an AWS login by an operator. That is the step he asked to remove.

**The owner's reactions (A)**

- 11-10 09:47, satisfied: "yes lets do it go all in finish it and get the job done!"
- 11-10 14:13, not satisfied: "man where is the architecure diagrams? can u open each for phase 1 and phase 2?"
- 11-10 14:21, 16:44 and later, lost: "what is forge", "man what is ci?", "what is admin done?"
- 11-10 16:45, not satisfied: "i don't want github actions , or anything like that i want something else something i can use"
- 11-11 09:52, worried: "will we have to do like aws login or it will be automatic and smooth experince?"
- 11-11 13:44, satisfied: "yes man u have everyhing , now in this rytho by what time we will finish?"
- 11-11 17:53, not satisfied: "why u cannot test this with playwright ? why do u need me/"
- 11-11 21:05, not satisfied with the first screen: "ithink we need to fix the cli such that we can select a projecet to work on , or start a new on, and this ... needs to be madhoob agent"
- 11-11 21:13, trust: "then build everything, stop at the eks move,"
- He asked for the finish time 9 times ("by what time we will be done?").

**What he must do today to use A for the brief**

1. Run `forge login` (done, valid to 12-11).
2. Run `forge`, make a project and type the request.
3. Wait for the build. Answer the questions of the lead.
4. Run `aws login`, then `forge gate <id> --ssm`.
5. Say yes: `forge approve <id>` or the dashboard button.
6. Run `forge gate <id> --deploy --ssm`.

Open on the board: F026 to F029, B014 and B015 are in review. B016 (a reviewer loop that uses up small budgets) is in work. F018 (EKS) waits for his go.

### 4.2 B - Madhoob Harness

**Matches the brief well**

- R8: one place, one command, from the prompt to the live URL.
- R15: the code is in git and on GitHub.
- "it can run locally in my machine" from R2.
- R14: guardrail levels in one file that he owns.
- R25: no frontend yet, as the brief said.
- Install for other people, which he asked for on 11-11.

**Drift**

- Skipped: the sandbox (R13). It was his choice for the laptop stage, but B is now on AWS and still has none.
- Skipped: Kubernetes (R24 says "with kubernates k8s and k9"), MCP and Composio (R5), a secret input for the user (R12), rollback and longer backups (R11), CI.
- Smaller than asked on days 1 and 2: local only. This was his choice ("should we prove it first locally").
- Not as he wants it today: the normal mode builds on his Mac. On 11-11 he asked for "the development in aws fully nothing in my mac". Host mode is the answer, and host mode is the weakest part.

**The owner's reactions (B)**

- 11-09 20:53, high bar: "don't stop until it is comaprable to reuslts of claude code or codex"
- 11-10 09:17, not satisfied: "why it stopoped?"
- 11-11 12:43 and 12:44, satisfied: "alright perfect, and it will run the agent in bypass mode?" and "perfrect and what we have now vs what we wil have once phase 1 is complete"
- 11-11 13:21, satisfied: "yes lets do this, and i want it to work with other projects as well"
- 11-11 17:52, not satisfied: "what are we waiting for ?"
- 11-11 18:20, not satisfied: "why do i get google chroem for testing ?" and "why ... does it say docker agent? and i want ASCII of Madhoob Agent"
- 11-11 20:20, not satisfied: "man still i get this ... madhoob: unknown option --host"
- 11-11 20:23, not satisfied: "it opens the shell in the server machine , i cannot copy the things like text as well, and it gives localhost url that is not like the aws link"
- 11-12 11:18, not satisfied: "man i still cannot copy things and past it in to my mac , how we can fix things?"

**What he must do today to use B for the brief**

- On the Mac: `madhoob notes "Build ... and deploy it to AWS"`. This works by the project's record. The build then runs on his Mac.
- In AWS: `brew upgrade madhoob` to v0.1.4, then `madhoob --host bookmarks`, then type "deploy to AWS dev". The agent said on 11-12 that the build, 30 of 30 tests, 7 of 7 browser tests and the blind check passed on the host for his bookmarks app. The deploy from the host failed before v0.1.4. I found no proof that it passes now. Copy and paste was still broken at 11:18.

## 5. Harness against plain Claude Code, as causes

Three causes: **owner** (his own choice), **method** (the harness, or its absence), **chance** (which option an agent happened to propose, or an outside limit).

| Difference | Cause | How I know |
|---|---|---|
| A is a server platform. B is a tool on one machine. | Chance, then owner. | The owner gave the same answer in both first dialogs. The agent of A recommended "Local start, EKS run". The agent of B recommended "Laptop agent, deploys to AWS". He took each. Then he cut A to one EC2 and B to the laptop. The harness had no part in this. |
| A has a sandbox. B has none. | Owner, after chance. | Both agents recommended gVisor and he agreed in both. B then asked about Docker memory for a laptop sandbox, and he answered "No sandbox on laptop now" against the recommendation. The question existed only because B went local. |
| A needs a yes for each deploy. B deploys alone. | Owner. | A plan note: "it should ask me before hand". B dialog: "Agent deploys all". |
| The gate of A is deep (static check, proxy, browser form step, setup token). | Method. | The gate itself came from the plan (F013). Its hardening came from tickets that blind verification or a failed proof produced: B007 (gate plans agent code without a leak of the deploy session), B010 (smoke test after a deploy), B011 (browser form, after the owner met "Invalid Origin"), B013 (first admin setup, from the M9 blind check). `compare-process.md` counts 8 bug tickets from 6 blind runs. |
| B gave host mode to the owner with no end-to-end proof. He found 4 faults, and a 5th today. | Method (absence). | The phase 1 blind check was named 4 times and did not run (`compare-process.md`, section 7). B had the same rule in the global `CLAUDE.md`. Nothing held the agent to it. |
| A has tickets, parked findings and 140 dated decisions. B has one memory file and one report. | Method. | The board and `factory memory add` are harness tools. `docs/report.md` of B is already behind: it lists the database deploy as not tested, and the transcript shows the notes app live with Aurora. |
| A has CI. B has none. | Method and chance. | The plan of A had a ticket "evals in CI" (F015). When the owner refused GitHub Actions, the open ticket forced a new answer (F020). In B the same sentence of the owner ended the topic, and no record asked for a new answer. |
| B has a product README and an install package. A has neither. | Owner for the package. Method for the README. | He asked B "how we are going to make this easily installed cli?". He never asked A. The root README of A is still the harness template, so the harness caused this gap. |
| A did about 4 times the work in the same owner time. | Method and owner. | 58 subagents with tickets as briefs, against 11 (`compare-process.md`). He also told A "go all in" on day 2, and told B to prove it locally first. |
| The owner asked "what is forge?" 3 times in A. | Method (side effect). | Messages of A carry ticket ids and product terms. `compare-process.md`, section 8. |
| A stopped each night on `aws login`. B lost night 1 to a hung command. | Chance and design, not method. | The stop hook of A was on and did not help: only the owner can sign in. |
| A used Bedrock. B used OpenRouter. | Owner. | "for openrouter, use bedrock now for models" (A). "i want to use openrouter kimik3.1" (B). |
| A has a dashboard and users. B has certificates. | Chance, then owner. | The same wish ("no aws login"). The agent of A proposed an API with sign-in. The agent of B proposed IAM Roles Anywhere. He approved each. |
| B has a mock before the build. A has live chat with the build. | Owner. | B: "ask and intergate and questions and make mock". A: "check how claude code works ... replicate the same". |

What the method did not cause: the choice of architecture, the size of the first step, the models, and the lost nights. What the method did cause: the depth of checks behind each feature of A, the record, the CI, the parallel work, and also the missing product README and the ticket words in messages.

## 6. Bottom line

1. Against the first message, A is closer today: it is closer in 12 of 26 requirements and B in 4, and it meets the one item the owner called "first", an agent on AWS with Kubernetes that one command starts.
2. Against what the owner said he wants by 11-11 (one command, no AWS login, nothing on the Mac), neither is there: A still needs an operator with an AWS login for each deploy, and the AWS mode of B cannot yet copy text or prove a deploy.
3. A is the better base to continue on, because the parts that are hard to add later are already live there: the sandbox, the isolation of each run, the checked deploy, backups with a restore drill, CI and a full record.
4. A must take from B the one-command path with no AWS login for a deploy, the install by `brew`, a product README with an honest limits section, the push of each app to a GitHub repo, and the questions with a mock before a build.
5. B must take from A a sandbox for the agents, a blind check before each hand-over to the owner, a rollback and longer backups for apps, a secret input command, and a list of open defects.
6. This verdict rests on the records of each project and on one health probe; I started neither product, and one run of each method is not a controlled test.

## 7. What I could not verify

- Any live behavior other than `GET /healthz` of A (200 on 11-12).
- The real AWS bill and the real model bill of each project.
- That the Jira-lite run of A studied the real Jira with Playwright (the ticket box is open).
- That the workers of A use an outside MCP server through the MCP gateway.
- That the deploy from the EC2 host of B passes with v0.1.4, and that copy and paste works.
- The use of Langfuse in B.
- The owner's notes on the plan page of A, except as the session summary quotes them. The exact time of each note is not in the transcript.
- The owner messages of A before its first context compaction come from the session summary and from the queued-message records, not from plain message records.
