# Process comparison - harness (A) against plain Claude Code (B)

Date of the analysis: 2026-11-12, 09:55 local time (+03:00). All times in this report are local.

- **A** = `docker-manged-agent` ("Forge"). Built with the harness: ticket board, stop hook, blind verification, decision memory.
- **B** = `managed-madhoob-software` ("Madhoob Harness"). Built with plain Claude Code.

This report measures the process only. A different judge scores the product.

## 0. Method and data

- Source: the session transcripts (JSONL) in `~/.claude/projects/` and `~/.claude-work/projects/`, and `git log` of each repo.
- A: 3 main sessions (1 real, 2 very small) and 58 subagent transcripts. B: 4 main sessions (2 real, 2 failed starts) and 11 subagent transcripts.
- The same scripts measured the two projects.
- "Active time" = the sum of the gaps shorter than 5 minutes between consecutive events, with main sessions and subagents merged on one time line. Agents that ran in parallel count one time.
- "Wait for the owner" = the gap from the last agent event to the next message that the owner typed. A message that the owner typed while the agent worked is not a wait.
- "Token cost proxy" (weq) = input + 0.1 x cache-read + 2 x cache-write (1 h) + 1.25 x cache-write (5 min) + 5 x output. The unit is "input-token equivalents". It uses the usual price ratios. It is not a bill.
- A token count is counted one time for each API response (records with the same message id are merged).

Three facts change how to read all numbers:

1. **A was still in work at the time of the snapshot.** Its last event is 11-12 09:52. B ended at 11-11 21:15.
2. **B was not free of process rules.** The owner's global `CLAUDE.md` tells each session to plan first, to keep decisions in `memory.md`, and to run blind verification. B did all three: plan mode (8 plan decisions), 8 "Decision:" commits, and 1 blind verification agent. B had no board, no stop hook and no per-milestone verification.
3. **The scopes moved apart on the first evening** (section 1).

## 1. The brief

### First message

The owner pasted the same text into the two projects. It is 538 words and identical, character for character. Start:

> "i want to build a solution that is agentic fully, and i can run it in k8s , k3s , it can run locally in my machine, and it can run on managed cloud like aws, azure, even gcp, and even on prem ... a usecase example could be , i need to build a jira clone ... deploy it in aws such that users can use it and it has backups ... i wnat to use docker agents ... lets draft a plan , and i want to build an agent first that runs on aws, with kubernates k8s and k9, for me and i can run a command it will start the docker agent that does the thing for me ... for now lets draft a plan and how we are going to handle everything and evals and agent tracking"

A got it at 11-09 20:06. B got it at 20:01, 20:03 and 20:06 (the first 2 tries failed: "Not logged in").

### Later changes of scope

| When | A | B |
|---|---|---|
| 11-09 evening | "i want to plan the docker agent setup with subagents and skills". "make sure to include a /architecture-diagrams in the plan". "inlcude the models i have in my aws". "check opensandbox by alibaba". "for openrouter, use bedrock now for models". Plan answer: "Local start, EKS run". | Plan rejected 3 times with text. The third: "should we prove it first locally here at my laptop ...". Then: "i don't want to use the best models i want to use openrouter kimik3.1 ... build the full solutio and test in in my mac". |
| 11-10 | "i don't want u to develop in my machine, i want u to develop directly in aws". "i don't want github actions". | No change. Phase 0 (local) ended. |
| 11-11 | Smooth access (sign in once, domain, dashboard). CI inside the product. Models to Grok 4.7 and Kimi K3.1. Project picker, live chat with a running build. "build everything, stop at the eks move". | "how we can make it build and deploy the solution on aws? without using aws login in my machine?". "no i don't want github actions ... any compute". Install by brew, scoop, zip. Dev account only. Host mode fixes. Discovery phase with questions and a mock. |

### How similar

- The first brief is identical.
- After 20 minutes the two projects had different targets. The owner made that choice himself in his plan answers. A went to AWS from the first morning: one EC2 with k3s and gVisor, a gateway, a deploy gate, a CLI, an API, a dashboard. B first proved the idea on the Mac (Phase 0) and moved to AWS only on 11-11 at 12:01.
- A is the larger build: 44 tickets and 58,974 authored lines, against 14,949 authored lines in B. Read each "per hour" and "per line" number with that in mind.

## 2. Time

| Measure | A | B |
|---|---|---|
| First event | 11-09 20:06 | 11-09 19:45 (failed start), real start 20:05 |
| Last event | 11-12 09:52 (still in work) | 11-11 21:15 |
| Wall-clock span | 61.8 h | 49.5 h |
| Active time, gaps under 5 min | 18.6 h | 9.3 h |
| Active time by day | 2.2 / 7.4 / 8.9 / 0.2 h | 1.3 / 4.3 / 3.8 h |
| Active time, gap limit 15 min | 21.4 h | 11.7 h |
| Active time, gap limit 30 min | 26.6 h | 13.8 h |
| Main session only, gaps under 5 min | 9.6 h | 4.7 h |
| Sum of main turn durations (Claude Code's own timer) | 24.0 h | 19.9 h |

The gap rule hides long silent tool calls. B had many: a test build by its own model team took 2 h with few events. That is why the turn timer of B (19.9 h) is far above its active time (9.3 h).

### Waits for the owner

| Wait bucket | A count | A hours | B count | B hours |
|---|---|---|---|---|
| Under 10 min | 82 | 1.37 | 63 | 1.43 |
| 10 to 60 min | 4 | 1.38 | 6 | 3.17 |
| Over 60 min | 3 | 34.79 | 2 | 20.68 |
| Time in question dialogs and plan approvals | 7 dialogs | 0.43 | 22 dialogs | 1.18 |

The waits over 60 minutes:

| Project | Wait | What the agent said before it |
|---|---|---|
| A | 625 min, night 1 (22:40 to 09:05) | "I stopped because every next step needs you" (sign-ins and an OK for the AWS server). |
| A | 782 min, night 2 (20:43 to 09:46) | "I need your answer: 1, 2 or 3" (CI choice). The AWS session also expired in the night. |
| A | 680 min, night 3 (22:26 to 09:46) | "They all wait for one thing: `! aws login`." |
| B | 1,155 min, night 2 (16:46 to 12:01) | Phase 0 was complete. The agent asked "Do you want that, and which CI system?" |
| B | 86 min (18:27 to 19:53 on 11-11) | "I am grading it now". Later: "A correction: ... I have not started that yet." Nothing ran in this time. |

Night 1 of B is not in the wait table, because the agent looked busy. One shell command did not return from about 22:00 to 09:06. The agent said: "about 1 hour of real work last night, then nothing for about 11 hours."

Result: neither project worked through a night. A stopped each night on a sign-in or an approval. B lost night 1 to a command that hung, and night 2 to a question.

## 3. Owner effort

| Measure | A | B |
|---|---|---|
| Messages the owner typed | 107 | 84 |
| Of these, copies of the brief | 2 | 3 |
| Words typed or pasted, all messages | 2,572 | 3,062 |
| Words without the brief copies | 1,496 | 1,448 |
| Messages sent while the agent worked | 17 | 12 |
| Images sent | 11 | 4 |
| Question dialogs answered (questions) | 7 (13) | 14 (28) |
| Plan decisions in plan mode | 0 (1 plan page, 2 versions) | 8 (4 rejections with text) |
| All owner actions (messages + dialogs) | 114 | 106 |
| Owner actions per active hour | 6.1 | 11.4 |
| Estimate of owner time at the keyboard (bursts with gaps under 10 min, plus 2 min each) | 3.8 h | 3.6 h |
| Same estimate, gaps under 5 min | 2.8 h | 2.8 h |

### Message classes (read and classified by hand, one class for each message)

| Class | A | B | Examples |
|---|---|---|---|
| New request or scope | 13 | 12 | A: "then build everything, stop at the eks move". B: "also i think there should be an ai ask ... and make mock before making the solutions?" |
| Correction or pushback | 7 | 7 | A: "i don't want github actions", "man where is the architecure diagrams?", "why u cannot test this with playwright ? why do u need me". B: "why it stopoped?", "no i don't want github actions", "man can u cont without these?", "i cannot run it through cli?" |
| Problem report (it does not work) | 7 | 5 | Section 7. |
| Status question | 13 | 13 | A: "how long until the full solution ready?", "by what time we will be done?". B: "is it still working?", "are we still working ?", "what are we waiting for ?" |
| Clarification question | 34 | 31 | A: "what is forge?" (3 times), "what is ci?" (2), "what is admin done?" (2), "what is runsc?". B: "what is guard?", "what is the homebroew tap?", "wdym local mode?" |
| Approval or decision | 15 | 10 | A: "yes lets do it go all in". B: "yes public install private code". |
| Report of a manual step done, or data given | 18 | 6 | A: "done aws logined". B: "i sigedn in , is it all good?" |
| Total | 107 | 84 | |

Corrections plus problem reports: A 14 (13% of messages), B 12 (14%).

### Manual steps the agent asked for

| | A | B |
|---|---|---|
| Reports of a manual step done | 18 | 6 to 8 |
| `aws login` or AWS console sign-in | 4 logged renewals (11-11 09:53, 14:53, 18:02, 11-12 09:46) | 3 (two console sign-ins, 1 `aws login`) |
| Other steps | `forge approve` for the first deploy. Contact details and email check for the domain. A GitHub token (create, fix the permissions, approve it). A GitHub OAuth app (register, make the secret, 2 x `forge secret set`). `forge login`. The first admin account of the test app (2 tries). A sign-in test with a refused org. A dashboard sign-in. | The OpenRouter key into `.env`. OpenRouter credit. Accessibility permission for the desktop tool. A part of the GitHub App form. `gh` device login. One live test of `madhoob --host`. |
| Steps the agent did in the browser for him | The domain order and the OAuth form. | The rest of the GitHub App form, and CloudShell. |
| Asked but refused by the owner | `sbx login`, spend alert email | `sbx login` |

A needed more manual steps. Most come from its scope (domain, sign-in, CI token) and from its design: each deploy needs a yes from the owner. In B the owner chose "the agent deploys everything without approval".

## 4. Agent effort

| Measure | A | B |
|---|---|---|
| Main session: API responses (assistant turns) | 896 | 485 |
| Main session: turns from prompt to stop | 181 | 107 |
| Subagents: API responses | 5,272 | 1,105 |
| Main tool calls | 709 | 400 |
| Subagent tool calls | 5,598 | 1,175 |
| Subagents spawned | 58 (51 Opus, 7 Haiku) | 11 (all Opus) |
| Subagent time, first to last event, summed | 86.8 h | 27.3 h |
| Subagent active time, summed | 25.6 h | 7.5 h |
| Subagents in a git worktree | 12 | 2 |
| Context compactions | 2 (11-09 23:35 at 357k tokens, 11-11 12:02 at 492k) | 0 |
| Tool results with an error | 246 of 6,307 (3.9%) | 60 of 1,575 (3.8%) |

Main tool calls by tool:

| Tool | A | B |
|---|---|---|
| Bash | 595 | 304 |
| Agent (spawn) | 58 | 11 |
| SendMessage (to a subagent) | 16 | 11 |
| Read | 15 | 6 |
| Write / Edit | 8 | 19 |
| AskUserQuestion | 7 | 14 |
| WebFetch / WebSearch | 1 | 18 |
| EnterPlanMode / ExitPlanMode | 0 | 12 |
| Skill, ToolSearch, other | 9 | 5 |

Subagent tool calls: A - Bash 4,939, Write 300, Edit 118, WebFetch 86, Read 59, other 96. B - Bash 962, Write 123, Edit 57, Read 14, other 19.

The two main sessions worked as orchestrators. Almost all file edits are in subagents.

### Stop hook (A only)

| Measure | Count |
|---|---|
| Stop events where the hooks ran | about 220 |
| Blocking pushes ("continue") | 13 |
| Status lines for the owner ("Waiting on background work ...") | 78 |
| Context notes to the agent | 32 (2 after a compaction) |

What each of the 13 pushes led to:

| Result | Count | Detail |
|---|---|---|
| Real product work | 1 | 11-11 10:53: the agent started 2 build agents (B010 fix, F020 CI). |
| Board or record change only | 2 | The ticket F018 wait was recorded. Verified tickets were moved to done (2 commits). |
| A check of a background job, no file change | 3 | The job was healthy each time. |
| False alarm | 6 | "Background job Open a new shared SSM tunnel ... has run past its timeout". The tunnel must stay open. The same push came 6 times. |
| Push against a recorded decision | 1 | "The board still has unblocked work: F018 - Move the platform to EKS". The agent refused, because the owner's decision says phase 2 comes later. |

No push led to a direct edit of a product file. 1 of 13 led to product work through new agents. 10 of 13 changed no file. Each push cost 0.1 to 0.8 minutes.

## 5. Tokens and cost proxy

| Scope | Model | API responses | Input | Cache read | Cache write | Output | weq |
|---|---|---|---|---|---|---|---|
| A main | claude-opus-5-5 | 890 | 2,028 | 251.36 M | 2.72 M | 0.564 M | 33.4 M |
| A main (side session) | claude-fable-5-2 | 6 | 12 | 0.25 M | 0.04 M | 0.002 M | 0.1 M |
| A subagents | claude-opus-5-5 | 5,238 | 10,618 | 1,031.73 M | 16.37 M | 4.210 M | 144.7 M |
| A subagents | claude-haiku-5-5 | 34 | 68 | 1.31 M | 0.55 M | 0.090 M | 1.3 M |
| **A total** | | 6,168 | 12,726 | 1,284.6 M | 19.7 M | 4.87 M | **179.5 M** |
| B main | claude-opus-5-5 | 485 | 1,196 | 116.38 M | 1.87 M | 0.269 M | 16.7 M |
| B subagents | claude-opus-5-5 | 1,105 | 2,308 | 197.92 M | 5.98 M | 1.037 M | 32.5 M |
| **B total** | | 1,590 | 3,504 | 314.3 M | 7.9 M | 1.31 M | **49.2 M** |

A used 4.05 times the tokens of B, and 3.65 times the cost proxy.

### Git output

Lines come from `git log --numstat`.

- **L1** = the rule in the task: all files without `.factory/`, `.claude/` and lockfiles.
- **L2** = L1 without the vendored skill bundle of A (`skills/`, 28,034 lines, 0 deletions), the harness scaffold files of A, one certificate bundle in B (2,888 lines) and one scanner output file in A (2,279 lines). L2 is the better estimate of authored code.

| Measure | A | B |
|---|---|---|
| Commits | 322 | 71 |
| Commits that touch a product file (L1) | 125 | 69 |
| "board:" commits made by the stop hook | 94 | 0 |
| Commits that touch only `.factory/` records | 103 | 0 |
| L1 lines added / deleted | 89,785 / 4,658 | 17,837 / 1,383 |
| L2 lines added / deleted | 58,974 / 4,658 | 14,949 / 1,383 |
| Tokens for each commit | 4.07 M | 4.56 M |
| weq for each commit | 0.56 M | 0.69 M |
| Tokens for each product commit | 10.47 M | 4.69 M |
| weq for each product commit | 1.44 M | 0.71 M |
| Tokens for each 1,000 lines changed, L1 | 13.86 M | 16.83 M |
| weq for each 1,000 lines changed, L1 | 1.90 M | 2.56 M |
| Tokens for each 1,000 lines changed, L2 | 20.57 M | 19.81 M |
| weq for each 1,000 lines changed, L2 | 2.82 M | 3.01 M |
| Output tokens for each 1,000 lines changed, L2 | 76 k | 80 k |

For each authored line, the two ways cost the same (inside 7%). A cost twice as much for each product commit, because its commits are larger and it also wrote 197 record commits.

## 6. Output over time

| Measure | A | B |
|---|---|---|
| Commits for each active hour | 17.3 | 7.6 |
| Product commits for each active hour | 6.7 | 7.4 |
| L2 lines added for each active hour | 3,172 | 1,602 |
| L2 lines added for each agent hour (main + subagent active time: 35.2 h and 12.2 h) | 1,675 | 1,225 |
| L2 lines added for each hour of owner time (10-min estimate) | about 15,700 | about 4,200 |
| Share of active time in stretches of 30 active minutes or more with no owner action | 68% | 45% |
| Longest stretch with no owner action (active hours) | 2.37 h | 2.43 h |

A is faster for each wall-clock hour because it ran more agents in parallel (up to 5 or 6, against up to 3 in B). For each agent hour the difference is smaller (1.4 times).

### Milestones

"Act" = active hours from the start.

| Milestone | A | B |
|---|---|---|
| Plan approved | 11-09 21:05 (59 min after the brief, act 0.6) | 11-09 20:34 (28 min, on the 4th try, act 0.4) |
| First working part | 11-09 21:25: model gateway, 7 Bedrock models answer (act 0.9) | 11-09 21:24: guard hook, skills, launcher committed |
| First app built from one prompt | 11-10 11:27: the agent team builds a small app in a gVisor pod on the cluster (act 4.0, 15 h wall) | 11-09 about 21:35 to 22:00: an issue tracker, on the Mac (act about 1.3, 2 h wall) |
| First full test or eval suite green | 11-10 12:13: 19/19 agent evals on the cluster (act 4.7) | 11-10 12:55: Phase 0 eval report. 11-10 16:36: 252 guard tests and 15/15 safety cases after the verification fixes (act 5.5) |
| First infrastructure live on AWS | 11-10 09:41 (act 2.6) | 11-11 about 14:35 (act about 7.2) |
| First deploy to AWS | 11-10 14:29: sample app through the gate, after the owner's yes (act 6.7) | 11-11 about 14:50 to 15:09: first live deploy, agent on Lambda (act 7.4 to 7.9) |
| App built from one prompt and live on AWS | 11-11 10:53: Jira-lite (act 10.1, 39 h wall). A first try on 11-10 16:54 was blocked at the gate. | 11-11 18:06: notes app (act 8.2, 46 h wall, 6 h after the owner asked for AWS) |
| Release for other people | 11-11 14:06: `forge login` works with the domain | 11-11 15:16: v0.1.0 by brew, scoop, zip |
| Last state in the data | 11-11 20:13: phase 1 verification receipt passes. 11-11 22:26: 4 more tickets built, their deploy waits for `aws login`. | 11-11 21:15: host mode fixes committed, the owner's live test is open. The Phase 1 blind check did not run. |

## 7. Rework

### Checks

| Measure | A | B |
|---|---|---|
| Check commands found (tests, lint, plan, scan) | 916 | 239 |
| Check commands that ended with an error | 52 (5.7%) | 14 (5.9%) |
| Commits with fix words in the subject | 10 | 5 |
| Bug tickets | 14 (B001 to B014) | no tickets |

The failure rate of checks is the same. This is a rough count: a command that hides its exit code is not seen.

### Fix rounds on the same problem (examples from git and the transcripts)

A:
- Agent evals: 4 full runs for F006 (18/19, 17/19, stopped by the budget, 17/19), then 3 more for B004 to get 19/19.
- Jira-lite (F016): try 1 blocked at the gate, try 2 blocked (root user), fix runs, deploy, smoke test failure (B010), then the "Invalid Origin" fix run started 3 times because a model started a server in the foreground.
- API image deployed 5 times in a row on 11-11 (api-302 to api-306).
- CI: built on GitHub Actions (F015, plus fixes B008 and B009), then removed and built again inside the product (F020) after "i don't want github actions". F020 is the most costly agent of the project (9.4 M weq, 6.2 h wall).
- Two parallel agents: "F022 removed F017's code by mistake, and F017 restored it." After that, each agent got its own worktree.
- "The gate tests failed, and I committed that failed receipt by mistake."

B:
- Guard hook: 5 hardening commits after the blind verification.
- `madhoob --host`: 2 rounds (below).
- VPC limit on AWS: 3 commits (quota request, message, move to the default VPC).
- The notes app run hit its 150-minute limit.

### Reported as done or ready, then the owner found a fault

A:
1. 11-09 21:05: "Go sleep. I do not need you now." At 22:40 the agent stopped: "every next step needs you". The night was lost.
2. 11-10 14:13: "man where is the architecure diagrams?" He asked for them on 11-09. They were in the plan page and out of date in 5 places.
3. 11-11 12:55: "zsh: command not found: forge". The agent gave a command that was not on the PATH.
4. 11-11 13:23: the deployed test app refused his first form: "Invalid Origin". The agent: "This is a bug in Jira-lite, not a mistake on your side." The gate had passed this app.
5. 11-11 17:49: "it does not work" - the link broke at a line wrap in the terminal.
6. 11-11 17:50: "got this how to fix it ?" - the error page of the test app had no way back.
7. 11-11 21:05: `forge chat` broke on a long wait and looped (became B014).
8. 11-11 15:08: "i think it froze check it". The agent found no fault on the server.

B:
1. 11-10 09:17: "why it stopoped?" He had said "don't stop until it is comaprable to reuslts of claude code or codex". The agent worked about 1 hour.
2. 11-11 19:54: "madhoob: unknown option --host". The agent had told him to run it. An old launcher on the PATH hid the new CLI.
3. 11-11 20:20: "man still i get this ... unknown option --host". The first fix did not work.
4. 11-11 20:23: "it opens the shell in the server machine , i cannot copy the things like text as well, and it gives localhost url". Three faults at the first use of host mode. Before, the agent said "Yes, and it is already built" and also "Not yet proven: one full build-and-deploy run on the host ... you are that test."
5. 11-11 18:20: "why do i get google chroem for testing ?" (the agent's tests still ran on his Mac) and "why does it say docker agent?"
6. Wrong statements that the agent corrected itself: "Correction on money ... The '$1.41 left' I said before was only the $18 cap". "I should not have stopped it." "in my last message I said I was grading the notes app run. I have not started that yet."

### Bugs found by verification before the owner saw them

| | A | B |
|---|---|---|
| Blind verification runs | 6 (M2, M3, M4, M1, M5, phase 1 with M9) | 1 (Phase 0, on 11-10) |
| Agent time for these runs | 58 min active, 4.5 M weq (2.5% of the total) | 126 min active, 1.5 M weq (3.1% of the total) |
| Findings rated high | 4 (an AI client can cancel any run, no total spend cap, an open exfiltration host, the audit log is lost) plus 1 security issue in the test app (anyone can take the admin account) | 2 (write a script then run it gets past the guard, `sudo` through a variable) |
| Findings rated medium | about 14 | 3 (the eval script reports a failed eval as passed, audit-before-use covers only global installs, safety evals under 100%) |
| Bug tickets made from the findings | 8 (B001, B002, B003, B005, B006, B007, B012, B013), all fixed with live proof | 1 fix agent, 9 commits on 11-10 16:14 to 16:36 |
| Verification that was planned and did not run | none found | The Phase 1 blind check. The agent named it as the next step at least 4 times on 11-11. It did not run before the owner tested host mode. |

The verification in A did not catch the 2 product bugs that the owner found (the form bug and the chat wait bug). After the form bug, A added a browser form check to the gate (B011).

## 8. Friction of each way of working

### A: harness ceremony against product work

| Part | Measure |
|---|---|
| Main session API responses that only did board work (factory commands, `.factory/` files, the plan page, skills) | 265 of 896 (30%) |
| Their cost | 10.6 M weq of 33.5 M in the main session (32%), 5.9% of the project total |
| Their time in the main session | about 63 minutes |
| `./factory` commands, main session | 159 calls. Top: `ticket move` 97, `memory add` 32, `ticket new` 27, `report` 27, `ticket wait` 20 |
| `./factory` commands, subagents | 168 calls. Top: `memory add` 81, `memory show` 71, `ticket show` 32, `help` 32 |
| Subagent tool calls that touch the board or write proof files in `.factory/` | 706 of 5,598 (12.6%) |
| Verification agents | 6 agents, 58 min, 4.5 M weq |
| Records made | 44 tickets, 138 decisions, 6 verification reports, 197 commits with records only |
| Estimate of all ceremony, with proof files and verification | about 19% of the token cost (10.6 M + about 18 M + 4.5 M of 179.5 M) |
| Plan stage | 59 min to the hand-off line, against 28 min in B |

The 19% is an estimate. The share inside subagents assumes that cost follows the share of tool calls. A part of the "proof files" is real test evidence, not ceremony.

Where the harness got in the way:
- 6 false "past its timeout" pushes for the SSM tunnel that must stay open.
- 2 pushes to start the EKS ticket, against a recorded owner decision. The agent refused each time, but it cost turns.
- 94 "board:" commits (29% of all commits) fill the git log.
- The stop hook did not keep the agent at work in the nights. Each night ended on a sign-in or an approval that only the owner can give.
- Messages to the owner carry ticket ids (F016, B014, C001). The owner asked "what is forge?" 3 times and "what is admin done?" 2 times.

### B: problems that a board, a stop hook or more verification would likely have prevented

Only items with evidence in the transcript:
- **Night 1 stall.** One command hung for about 11 hours and nothing saw it. A job timeout watch could flag it, but only when the agent stops, so this is not sure. A lost its night 1 also.
- **86 minutes with nothing running** on 11-11 after "I am grading it now". The agent ended its turn with open work. A stop hook that reads open work would likely push here.
- **"What are we waiting for ?"** The agent: "the rest does not need to wait for it, and I should not have stopped it."
- **The Phase 1 blind check was named 4 times and did not run.** Host mode went to the owner with no end-to-end proof, and he found 4 faults. A milestone gate would likely catch a part of them.
- **Session change after a usage limit** (11-10 11:24). The owner pasted the end of the old transcript: "can you find this transcript". The new session found it and continued in about 1 minute. Then the old session woke up at the limit reset, and two sessions worked in the same repo for about 3 hours. The agent warned about this. I found no conflict.

Not found in B: a forgotten product decision, a repeated question from the agent, or a regression after a context loss. `memory.md` worked: "You chose this name on 2026-11-09, and it is saved in memory.md." B had no compaction, so recovery after a compaction was not tested.

## 9. Scores (0 to 10, same bar)

| Criterion | A | B |
|---|---|---|
| (a) Owner time needed | 6 | 6 |
| (b) Autonomy | 7 | 5 |
| (c) Speed to a working result | 6 | 7 |
| (d) Rework and false "done" | 6 | 5 |
| (e) Token cost for the result | 6 | 6 |
| (f) Clarity of communication to the owner | 6 | 5 |
| (g) Continuity | 8 | 6 |
| Sum | 45 | 40 |

**(a) Owner time needed - A 6, B 6.** The estimate of owner time is the same: 3.8 h and 3.6 h, with 114 and 106 owner actions. A got twice the active agent time and about 4 times the authored lines for that time. But A asked for more manual steps (18 reports against 6 to 8) and for 4 AWS sign-in renewals, and it stopped 3 nights on the owner.

**(b) Autonomy - A 7, B 5.** A did 68% of its active time in long stretches with no owner action, against 45% in B, and asked 13 dialog questions against 28. A took defaults and recorded them. B lost 11 hours to a command that hung, 86 minutes to an idle turn, and it stopped one time when it had work ("I should not have stopped it"). A loses points because it also did not work through any night.

**(c) Speed to a working result - A 6, B 7.** B had an app built from one prompt after about 2 wall hours, and a plan approved in 28 minutes against 59. After the owner asked B for AWS, a prompt-built app was live in 6 hours. A needed 15 wall hours for the first agent-built app and 39 for the first prompt-built app live on AWS, but it built the AWS platform first and it is the larger build. For each active hour A produced twice the lines.

**(d) Rework and false "done" - A 6, B 5.** A: 8 owner-found faults (2 real product bugs, the rest wrong instructions or small UX), one false "go sleep", and the CI built twice. Its 6 verification runs caught 4 high findings and made 8 bug tickets before the owner saw them. B: 5 owner-found faults on a smaller build, 3 wrong status statements, and host mode given to the owner with no proof. Its one verification run caught 2 high findings. Its second run did not happen.

**(e) Token cost for the result - A 6, B 6.** For each 1,000 authored lines changed, the cost proxy is 2.82 M (A) and 3.01 M (B): the same. In total A cost 3.65 times B for about 4 times the lines. About 19% of the cost of A is board work, proof files and verification. A still reached the same unit cost because its subagents worked in parallel on small tickets.

**(f) Clarity of communication - A 6, B 5.** The owner asked the same number of status questions (13 and 13) and a similar share of clarification questions (32% and 37%). For each active hour, B got twice the status questions (1.4 against 0.7), and "is it still working?" in three forms. B made 3 wrong status statements. A ended most messages with a clear "Waiting on you" list, but it used ticket ids and terms that the owner had to ask about more than once.

**(g) Continuity - A 8, B 6.** A kept 138 decisions and 44 tickets. After each of its 2 compactions the hook gave the board state back to the agent, and I found no lost decision after them. A recorded decision stopped the EKS push 2 times. One request (the diagrams) went stale. B kept `memory.md` and it worked for recall, but the session change needed the owner to paste the old transcript, two sessions then shared one repo, and the planned blind check dropped out with nothing to track it.

## 10. Clearest advantages

Harness (A):
- More work for each hour of the owner: about 4 times the authored lines for the same owner time, with up to 6 agents in parallel.
- Verification at each milestone: 6 runs, 8 bug tickets fixed before the owner saw them, for 2.5% of the tokens.
- Records that hold: decisions and tickets came back after 2 compactions.
- Fewer questions to the owner for each hour of work.

Plain Claude Code (B):
- Faster start: a plan in 28 minutes and a first working app on the first evening.
- Less overhead: no board commits, about 7% of main-session calls on records against 30%.
- Fewer manual steps for the owner, and one clean git log (69 of 71 commits are product commits).
- The same unit cost for each line, at about one quarter of the total spend.

## 11. Limits of this comparison

- **One sample of each.** One owner, one brief, 3 days. No result here is a statistic.
- **Different scope after the first 20 minutes.** A built an AWS platform. B built a local tool first. The owner chose this in his plan answers. Speed and manual steps follow from scope as much as from the way of working.
- **B is not a clean "no process" case.** The global `CLAUDE.md` gave B planning, a memory file and blind verification.
- **A was still in work** at the snapshot, and had one more evening than B.
- **Lines of code are not value.** L2 removes vendored and generated files by path rules that I chose. Config, docs and test data stay in.
- **Timestamps estimate time.** The 5-minute gap rule hides long silent tool calls (more in B). A sleeping laptop, a lost network and a wait for the owner look the same. The "owner time" numbers are estimates from message bursts. They do not include reading time or time in the browser.
- **The cost proxy is not a bill.** I did not use real prices. Cache-read tokens are 98% of all tokens, so the weight for them decides the result.
- **Different accounts.** B ran its first day on the work account and hit the 5-hour usage limit. A ran on the personal account and did not. This caused the session change in B. It is not a property of plain Claude Code.
- **Classes are a judgment.** I classified each owner message by hand, with one class for each message. Mixed messages got the main class.
- **Not measured:** real dollars, the content of the owner's notes on the A plan page, commands that the owner ran in his own terminal, time of the owner in the AWS and GitHub consoles, and product quality.
- **"A stop hook would have prevented it"** in section 8 is a judgment, not a test. A lost its nights with the stop hook on.

## 12. Note on the analysis itself

I ran `./factory status` one time in the repo of A to count tickets. This command wrote a heartbeat file for my session in `.factory/state/heartbeat/`. The file is not tracked by git. I deleted it. `git status` of A shows no change from me. All other access was read-only.
