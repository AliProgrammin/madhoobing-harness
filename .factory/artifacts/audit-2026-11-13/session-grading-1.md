# Session grading 1: past sessions of the 9 projects

Date: 2026-11-13. Window: 14 days, 2026-10-30 13:00 to 2026-11-13 13:11 UTC. Read-only study. It
changed no project. The lists at the end are ticket drafts. Each names its project.

## Summary

- **Sample:** 13 main sessions with 4 or more human messages, in 5 of the 9 projects: 308 human
  messages. The other 4 projects (atlas-platform, cg-dev, orlan-codex, my-marketing) had no session
  with a user in 14 days. Their Codex runs were scripted `codex_exec` runs with no user.
- **Rubric totals in the sample:** 10 wrong guesses, 9 false "done", 14 cases of work given to the
  user, 9 repeated corrections. The largest kind is still work given to the user.
- **Learned skills:** 45 learned skills (`scope: project`) in 7 projects. 43 meet the rule of
  the brief for a pile of facts (over 40 lines, or fact paragraphs with no steps). Only 2 do not.
  15 of the 17 skills of igrafx-trial are fact paragraphs with no steps.
- **Skills nobody opened:** 39 of the 45 learned skills were not opened in 14 days. 23 of these
  are in projects with no session. In active projects, 16 of 22 were not opened, all in
  igrafx-trial. Only 5 learned skills were opened 3 times or more (parallel-worktree-merge 43, dokploy-deploy 12,
  parallel-worktree-agents 8, staging-diff 3, beyon-deploy 3).
- **The largest gap:** Forge (docker-manged-agent) had 142 transcripts in 14 days and has 0
  learned skills. Its deploy procedure (helm, OpenTofu, ECR) repeats in about 70 transcripts.

## 1. Method

- Sessions: all Claude Code and Codex session files with events in the window whose folder is in
  one of the 9 projects. Subagent transcripts count as agents, not as user sessions.
- Grading: for each sample session, I read each human message that has a correction cue ("man",
  "why", "still", "not", "where", "again" and similar), with the last assistant text before it.
  Forge session 22b77fdb was graded on 11 Nov in `audit-2026-11-10/session-22b77fdb.md`. I took
  its counts from that report and did not read it again.
- Rubric: wrong guess (the agent built or answered a different thing), false done (the agent said
  it works, the user found it does not), work given to the user (a step the agent could do), repeated
  correction (the same correction 2 or more times, in one session or across projects), repeated
  procedure with no skill (the same command sequence in many transcripts, and no learned skill).
- Repeated procedures: the first commands of each shell call, counted per project over all
  transcripts (main and subagent) in 14 days.
- Learned skill: a folder in `<project>/.claude/skills/` whose `SKILL.md` has `scope: project`.
  "Opened": a session read that `SKILL.md`, called the Skill tool with the name, or typed the slash
  command. Steps: numbered lines. Fact paragraphs: prose paragraphs that are not lists or headings.

## 2. Sessions in 14 days

| Project | Main sessions with a user | Subagent transcripts | Human msgs | Codex sessions with a user |
|---|---|---|---|---|
| docker-manged-agent (Forge) | 5 | 133 | 168 | 0 |
| Agentic-lab | 7 | 84 | 124 | 0 (9 scripted runs) |
| orlan-claude | 4 | 167 | 58 | 0 |
| igrafx-trial | 1 | 2 | 10 | 0 |
| beyonway-surf | 1 | 25 | 9 | 0 (8 scripted runs) |
| atlas-platform | 0 | 0 | 0 | 0 |
| cg-dev | 0 | 0 | 0 | 0 |
| orlan-codex | 0 | 0 | 0 | 0 |
| my-marketing | 0 | 0 | 0 | 0 |

## 3. Grades

| Project | Session | Dates | Human msgs | Wrong guess | False done | Work given to user | Repeated correction | Repeated procedure, no skill |
|---|---|---|---|---|---|---|---|---|
| Agentic-lab | 3f3c166e | 11-01 to 11-04 | 50 | 0 | 2 | 3 | 1 | yes: pilot logs |
| Agentic-lab | 08f25a2a | 11-07 to 11-12 | 31 | 0 | 1 | 0 | 0 | - |
| Agentic-lab | 4a0ddc5c | 11-02 to 11-06 | 17 | 2 | 0 | 1 | 0 | - |
| Agentic-lab | 1ab6c467 | 11-01 | 9 | 2 | 0 | 0 | 0 | - |
| Agentic-lab | 5558a657 | 11-08 to 11-09 | 10 | 0 | 0 | 0 | 1 | - |
| igrafx-trial | 32f4f60a | 11-08 to 11-11 | 10 | 1 | 1 | 1 | 0 | - |
| orlan-claude | 286bcebb | 11-02 to 11-07 | 13 | 0 | 1 | 1 | 1 | - |
| orlan-claude | f5ea9957 | 11-02 to 11-03 | 8 | 1 | 0 | 0 | 0 | - |
| orlan-claude | 42d95200 | 11-07 to 11-11 | 33 | 0 | 2 | 2 | 2 | - |
| orlan-claude | b4b079c3 | 11-12 | 4 | 0 | 0 | 1 | 1 | - |
| beyonway-surf | f00ac6ef | 11-01 to 11-05 | 9 | 0 | 0 | 0 | 0 | - |
| docker-manged-agent | 22b77fdb | 11-09 to 11-12 | 86 | 3 | 1 | 4 | 2 | yes: deploy |
| docker-manged-agent | 49b80a0b | 11-12 to 11-13 | 28 | 1 | 1 | 2 | 1 | yes: deploy |
| **Total** | 13 | | 308 | 10 | 9 | 14 | 9 | |

Not graded: Forge session 0c9b74d1 (12 Nov). 45 of its 46 human messages are "continue", sent in
one minute after a terminal restore. The user did not type them.

### Evidence for the repeated corrections

| Correction | Where | User's words |
|---|---|---|
| Test it yourself in the headless browser | Forge 11-11, orlan-claude 11-12 | "man u can test with playwright cli headless" |
| Show the plan or mock, do not ask for a "go" first | orlan-claude 11-07, Forge 11-12 (2 times) | "where is the mock?", "where is the plan?" |
| Open the file for me | Agentic-lab 11-03 (2), orlan-claude 11-06; beyon-graphify 3 times (not a harness project) | "can you open the pptx", "open it again" |
| An email code does not arrive | Agentic-lab 11-03, 3 times | "I never received the email" |
| A step the user does not understand, asked 3 times | orlan-claude 11-09 | "what is the premsison u need for cmux i don't get it ?" |
| A removed feature is still in the repo | Agentic-lab 11-08 | "man we removed the markeing agent long time ago plz fix the repo where it stands" |
| The same warning keeps coming | orlan-claude 11-09 | "this keeps coming why? ... plz fix" |
| Work runs one ticket at a time | Forge 11-13, Madhoobing-harness 11-13 | "is there other work that we can do while that is working?" |

### Repeated procedures (transcripts in 14 days)

| Project | Procedure | Transcripts | Calls | Learned skill |
|---|---|---|---|---|
| docker-manged-agent | `helm upgrade`, `helm template`, `helm lint`, `helm history` | 71 | 655 | none |
| docker-manged-agent | `kubectl get` checks | 74 | 498 | none |
| docker-manged-agent | `tofu plan`, `tofu apply` | 30 | 136 | none |
| docker-manged-agent | `aws ecr describe-images` | 35 | 68 | none |
| docker-manged-agent | `forge run` and `docker agent` smoke runs | 36 | 333 | none |
| Agentic-lab | `aws logs filter-log-events`, `aws ecs describe-*` on pilot | 8 | 166 | none |
| orlan-claude | `ssh myvps` | 31 | 364 | dokploy-deploy (in part) |
| orlan-claude | `scripts/agent-env.sh` stack | 109 | 353 | parallel-worktree-merge (in part) |

## 4. Lessons that no agent wrote down

I checked each against the project `memory.md`, `project.md`, `AGENTS.md`, `docs/` and
`.claude/skills/`.

| # | Project | Lesson | Proof it is not written |
|---|---|---|---|
| 1 | docker-manged-agent | The deploy and check procedure of the Forge platform (image to ECR, helm template and lint, helm upgrade, kubectl checks, helm history for rollback, tofu plan and apply). | No learned skill in the project. "helm upgrade" is in no memory line, skill or doc. Only in tickets and proof files. |
| 2 | orlan-claude | The one-time macOS permission that lets cmux control PowerPoint: what it is, how the agent asks for it in one line, and how it checks it. | "cmux" is in no memory line or skill. The agent asked 3 times on 11-09; the user did not understand. |
| 3 | Agentic-lab | The marketing agent and studios left the product (user, 11-08; D253 puts them behind a flag). D002, D004 and D088 still say how the marketing agent works. | The three decisions are active in the Index. The user had to say "we removed the marketing agent long time ago". |
| 4 | Madhoobing-harness (all projects) | After the agent makes a file for the user (pptx, video, html), it opens the file on the Mac in the default app. A printed path is not a delivery. | The `browser` skill covers web pages only. The user asked "open it" 6 times in 14 days in 3 folders. |
| 5 | Madhoobing-harness (all projects) | During a long run, the agent gives a one-line progress note before the user asks. | Status questions rose to 12 per 100 messages in the window (4 per 100 on 12 Nov). The agreement asks for a progress update only when only background work remains. |

Two more, smaller:
- Agentic-lab: the pilot log reading procedure (`aws logs filter-log-events`, ECS describe) in 8
  transcripts has no skill.
- igrafx-trial: "compare with their solution side by side, fonts and ratios" came after a "done".
  The demo compare procedure is not a step in any skill.

## 5. Learned skills that are piles of facts

Rule of the brief: over 40 lines, or paragraphs of facts with no steps.

| Project | Skill | Lines | Numbered steps | Fact paragraphs | Opened in 14 days | Action |
|---|---|---|---|---|---|---|
| orlan-claude | beyon-deploy | 204 | 0 | 18 | 3 | Cut. The stack it describes was deleted on 11-02 (the skill says so). Move the resource table to a doc. |
| orlan-claude | dokploy-deploy | 162 | 5 | 10 | 12 | Split: keep the release steps, move the tables and traps to `docs/`. |
| orlan-claude | parallel-worktree-merge | 59 | 5 | 0 | 43 | Trim to 40 lines. Most used learned skill. |
| igrafx-trial | capture-staging-checks | 158 | 0 | 28 | 0 | Split by subject, or cut. Learned from 18 tickets. |
| igrafx-trial | model-workspace-checks | 88 | 0 | 38 | 0 | Split by subject, or cut. Learned from 17 tickets. |
| igrafx-trial | full-source-load | 79 | 17 | 9 | 1 | Split: keep the steps. |
| igrafx-trial | local-recovery-checks | 63 | 0 | 20 | 0 | Cut or turn into steps. |
| igrafx-trial | igrafx-source-discovery | 55 | 9 | 14 | 0 | Split: keep the steps. |
| igrafx-trial | standalone-package-checks | 55 | 0 | 8 | 0 | Cut or turn into steps. |
| igrafx-trial | document-version-integrity | 46 | 0 | 18 | 0 | Cut or turn into steps. |
| igrafx-trial | local-account-checks | 46 | 0 | 17 | 0 | Cut or turn into steps. |
| igrafx-trial | demo-regression-checks, agent-model-checks, notification-delivery-checks, dashboard-read-checks, retained-metadata-comparison, recording-parity-checks, blind-review-runtime | 18 to 39 | 0 | 4 to 12 | 0 | Fact paragraphs, no steps. Merge into 1 checklist or cut. |
| atlas-platform | dokploy-dev-deployments | 80 | 0 | 14 | 0 (no sessions) | Turn into steps. |
| atlas-platform | fresh-statistics | 51 | 0 | 8 | 0 (no sessions) | Turn into steps. |
| atlas-platform | real-import-browser-checks, exact-money | 33, 21 | 0 | 7, 6 | 0 (no sessions) | Fact paragraphs, no steps. |
| cg-dev | beyon-aws-traps | 37 | 0 | 3 | 0 (no sessions) | A list of traps, no steps. Keep as a doc, not a skill. |
| orlan-codex | 11 skills (invite-magic-return, local-stack, mcp-call-audit, multipart-upload-check, office-render-check, render-fixture-check, render-queue-tests, slide-region-pointer, static-client-path, topic-transfer, version-render-refresh) | 12 to 20 | 0 | 1 to 5 | 0 (no sessions) | Short fact notes, no steps. Merge into 1 or 2 skills with steps. |
| Agentic-lab | parallel-worktree-agents, staging-diff | 51, 46 | 4, 5 | 1, 1 | 8, 3 | Over 40 lines. Trim. |
| my-marketing | viral-playbook, remake-reel, voice-reel, brand-manager, explainer-reel, viral-research, zernio-publish | 88 to 169 | 4 to 8 | 1 to 5 | 0 (no sessions) | Over 40 lines. These are content playbooks. Split the steps from the reference text. |

Not piles: igrafx-trial laptop-load-checks (40 lines, 5 steps) and policy-governance-source-checks
(27 lines, 10 steps).

## 6. Skills that no session opened in 14 days

Projects with no session in 14 days: every skill there is unopened, which says nothing about the
skill. These are atlas-platform (18 skills), cg-dev (16), orlan-codex (25) and my-marketing (73).

Projects with sessions:

| Project | Transcripts in 14 days | Learned skills not opened | Harness skills not opened |
|---|---|---|---|
| igrafx-trial | 3 Claude | 16 of 17 (only full-source-load was opened, 1 time) | adopt, browser, browser-qa, design-mock, frontend-design, grill, harness-cli, parallel-agents, plan-review, red-team-review, security-check, simple-english, unslop, demo-readiness-audit, parallel-opus-build |
| Agentic-lab | 91 Claude | none | adopt, browser, design-mock, grill, impeccable, parallel-agents, security-check, simple-english, unslop |
| orlan-claude | 171 Claude | none | adopt, agent-desktop, browser, business-consultancy, harness-cli, parallel-agents, plan-review, simple-english, unslop |
| docker-manged-agent | 142 Claude | (has none) | adopt, browser, red-team-review, simple-english, unslop |
| beyonway-surf | 26 Claude | (has none) | adopt, parallel-agents, red-team-review, unslop |

Across all 5 active projects, no session opened `adopt` or `unslop`. `browser` was opened only in
beyonway-surf (2 times); `browser-qa` was opened 35 times in 4 projects. This agrees with the plan
to merge `browser` into `browser-qa`.

## 7. Ticket drafts

Each block is ready to paste with `./factory ticket new` in the project it names.

### docker-manged-agent

**Title:** A learned skill for the Forge platform deploy and its checks
- Goal: an agent deploys and checks the platform from one skill, not from memory of old tickets.
- Done when: `.claude/skills/forge-platform-deploy/SKILL.md` exists with `scope: project`, under 40
  lines, as numbered steps (image to ECR, helm template and lint, helm upgrade, kubectl checks,
  rollback with helm history, tofu plan and apply); the next deploy session opens it, proved by the
  session record.

### orlan-claude

**Title:** Record the cmux PowerPoint permission as one step with its check
- Goal: the agent asks for the macOS permission once, in one line the user understands.
- Done when: a memory line or skill step names the permission, the exact screen the user sees, and
  the command that checks it; the agent asks for it at most once per machine.

**Title:** Cut beyon-deploy and split dokploy-deploy
- Done when: beyon-deploy leaves `.claude/skills/` (its resource table moves to a doc, the stack is
  deleted); dokploy-deploy is under 40 lines of steps and its tables are in `docs/`.

### Agentic-lab

**Title:** Retire the marketing agent decisions and remove its traces
- Done when: D002, D004 and D088 are retired or superseded with `./factory memory retire` and the
  reason "marketing agent removed, D253"; a search of the repo for the marketing agent finds only
  code behind the flag.

**Title:** A learned skill for reading pilot logs
- Done when: a skill under 40 lines lists the steps to find the pilot service, read its logs for a
  time range and name the error, with no secret printed.

### igrafx-trial

**Title:** Turn 15 fact-pile skills into a few step skills, or cut them
- Done when: each learned skill is under 40 lines and has numbered steps, or it is removed; the
  facts that stay true move to `docs/` or `memory.md`.

### atlas-platform, cg-dev, orlan-codex, my-marketing

**Title:** Turn learned skills into steps before the next session
- Done when: each `scope: project` skill is under 40 lines and has numbered steps, or it is merged
  or removed. (No session used them in 14 days. Do this when the project becomes active.)

### Madhoobing-harness

**Title:** The agent opens a file deliverable for the user
- Done when: the agreement or the `browser-qa` skill says: after making a pptx, video or html for
  the user, open it in the default app and say it is open; a test or eval shows the agent does it.

**Title:** A progress line before the user asks
- Done when: during a run over 15 minutes, the agent writes a one-line progress note; the next
  measure shows fewer than 6 status questions per 100 human messages.

**Title:** Remove `adopt` and `unslop` from projects where no session opens them, and merge `browser`
- Done when: a decision on each of the 3 skills is in memory, and `size` shows the change.

## 8. Limits

- 13 sessions, 1 reader. The cue filter can miss a correction with no cue word.
- "Opened" counts a read of the `SKILL.md` path or a call by name. An agent that follows a skill
  it read before the window is not counted.
- 4 of the 9 projects had no session. Their skill counts say nothing about the skills.
- The steps count reads numbered lines only. A skill with steps as bullets counts as 0 steps.
- No quote holds a secret or content of `credentials.md`.

Scripts: `/private/tmp/claude-501/measure-6/` (`grade_extract.py`, `skills.py`, `skillopens.py`,
`procs.py`, `inventory.py`).
