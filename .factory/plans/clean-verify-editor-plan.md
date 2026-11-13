# Plan: clean projects, a checker that drives the app, and the last editor parts

**Decision asked:** approve 7 parts, in this order. Part 1 is small and can ship today.

| # | Part | What you get | Size |
|---|---|---|---|
| 0 | An agent uses the wait time | While one helper agent builds, the main agent starts the other free work without your question | small |
| 1 | Clean-up each time | The harness removes its own leftovers and shows the waste of a project as a list | small |
| 2 | A recipe to start and drive each app | "Done" means that an agent saw the feature work as a user | medium |
| 3 | The last editor parts | Problems panel, "Run a command", files open from every panel | medium |
| 4 | One clean-up run in 4 projects | About 34,000 dead lines and 30 MB removed, with your yes per list | small per project |
| 5 | The open work from the earlier investigations | Old decisions retired, sessions graded, the harness review finished | medium |
| 6 | Forge and Madhoob | One product continues, proved by one test | your decision |

## Part 0 - An agent uses the wait time (added 13 Nov, small, first)

**The defect:** in Forge today, one helper agent built for 34 minutes and the main agent only waited. It started 2 more agents only after you asked "is there other work that we can do?".

| Cause | Detail |
|---|---|
| The stop hook tells you, not the agent | While a job runs, the hook writes "While this runs: F055" into the line that you see. The agent gets no instruction. |
| It names one ticket | It named the first ready ticket. That one shared files with the running work. The 2 tickets that were free were not named. |
| The rule is text only | "While it runs, do other work in the goal" is a sentence in the agreement. |

| Fix | Detail |
|---|---|
| The hook pushes the agent one time | When a job runs and tickets are ready, the agent gets the full list: "Start the ones that touch other files. For each one that must wait, say why in one line." Then it can wait. |
| One push per wait, not more | No loop. If nothing can start, the agent says so one time and the wait continues. |

Measured on 12 Nov: for 69% of the agent time, only one agent ran. This fix aims at that number.

## Part 1 - Clean-up each time (harness version 43)

| Change | Detail |
|---|---|
| An update keeps one backup | `factory update` deletes the older update backups. Today each update leaves about 1 MB, and nothing removes it. |
| `./factory size --waste`, read-only | No new command: the waste lists are part of the existing `size` command. It uses the dead-code tool of each language (for example knip, vulture), and sorts each finding as safe, careful or risky. One list per kind of waste: tracked files that `.gitignore` excludes, old proof files that no ticket links to, scripts that nothing calls, exact copies, files over 1,500 lines, large binary files, a README that is still the template. It counts and lists. It judges nothing. |
| `./factory size --clean` | Removes only what is safe: old backups, old proof files with no link, tracked files that are ignored. Everything else stays a list for you. |
| One line in each report | "Waste: 25 files, 1.2 MB: ./factory size --waste". Only when the count is above 0. |
| A clean-up ticket at each milestone end | `next` proposes one ticket: remove what the waste list shows, tests stay green, the size number goes down. |
| Board ids in product text | The existing check also reads strings in source code: help text and text that goes to a model. |
| Agents know the kinds of waste (your comment) | A short list in the `harness-cli` skill, "What does not belong in the repo": content that is not product, board ids in text for users, hand copies, tool output, one-off scripts after use, files over 1,500 lines, template leftovers. Each line says where the thing goes. |
| The agent sees the waste count while it works | `next` shows the waste count of the project one time per goal, with the command for the list. A new file of a waste kind shows in the report of the ticket that made it. So the agent that made it removes it. |
| A place for content that is not product | Research, course notes and source art go to a folder outside the repo, or to one named folder that git ignores. `project.md` names that place, so each agent knows it. |

## Part 2 - A recipe to start and drive each app (harness version 44)

This is the best idea in pstack (Lauren Tan, MIT license). We take the idea and write our own text.

| Change | Detail |
|---|---|
| One file, `.factory/verify.md` | How to start the app from zero, a health check, how to drive it, what counts as proof, how to stop it. It takes the place of the "Try it yourself" section in `memory.md`, so the count of places stays the same. |
| It costs no extra hour | The agent does not write it at the start. The first working slice must already start and drive the app. The agent saves the commands that it used. A known stack (Next.js, a Go CLI) starts from a filled template. |
| A feature map, in the same file | A few lines per feature, from the user's view: how to get to it, how to use it, known traps. It grows by one entry when a user-facing ticket is done, written by the agent that just used the feature. The blind checker reads it and still does not see the build details. |
| A second agent for a user-facing ticket | Before "done", a new agent uses the feature through the map. A warning when it is missing, not a refusal. |
| A repeated correction becomes a check | When you correct the same mistake 2 times, the agent adds a lint or a test that fails on that mistake. A table in `project.md` pairs each rule with its check. |
| A "new user" pass at each milestone end | One agent gets only the product and its README. It installs it, uses it, and lists what is hard. This is how the 10 ideas from Madhoob were found, by hand. |
| A click-path check (idea from ECC) | The checker follows each button through all its states, not only "the page loads". A few lines in the browser skill. |
| Short step lists per kind of task | Bug, feature, refactor: 5 to 7 steps in the ticket. A skipped step gets one line with the reason. This replaces free-form records. |

**Not taken from pstack:** model setup per role, its decision log, its 4-skill design flow for each feature, formal verification. They add agents and records, and our measured problem is too much of both.

## Part 3 - The last editor parts

| Change | Detail |
|---|---|
| Problems panel | It shows the output of the project's own check commands (type check, lint) as file, line and message. A click opens the file at the line. No language server. |
| Output tab | The full text of the last check run. |
| "Run a command" on the empty screen | Opens the command palette. |
| Files open from every panel | Board, Artifacts and Source Control open a file in the editor. The palette finds files. |
| Small defects | A new file shows in the tree at once. A refusal message shows no check mark. |
| The Lavish panel leaves the app | The app still has the old Lavish panel. Plans and explanations open in the Plannotator review. |

## Part 4 - One clean-up run in 4 projects

The audit result is on the next page. I write the tickets into the board of each project. The agent of that project does the work, and you approve each list before a deletion.

## Part 5 - The open work from the earlier investigations

| You asked | State | Work in this part |
|---|---|---|
| 9 Nov: remove dead code, old tests, retired features | Decided, not built | It is Part 1. One more rule: a ticket that retires a feature also removes its code. |
| 9 Nov: grade past sessions against a rubric | Decided, not built | No new command: a procedure in the existing `verify` skill. An agent reads a sample of past sessions against a rubric. It does 3 things: it finds lessons that no agent wrote down (Forge: 96 tickets, 0 learned skills), it splits or cuts a learned skill that grew into a pile of facts, and it removes a skill that no session opened. |
| 11 Nov: independent review of the harness | 3 of 5 steps done | Retire about 37 old decisions (the index has 127 lines, the limit is 120). Fix the heavy-check lock, the security gaps and the small bugs from the review. |
| 11 Nov: measure again after the changes | Not done | Run the time study and the corrections study again, and compare with the numbers of 12 Nov. |
| Today: test a rule before it stays (idea from ECC) | New | Compare 3 runs: with the rule, without it, with a dummy rule. A rule with no effect leaves the agreement. |

## Part 6 - Forge and Madhoob

| Step | Detail |
|---|---|
| 1. One test | Give both the same small app. Compare the time, your steps and the result. About 1 hour and a few dollars. |
| 2. You decide | My take and the Codex take: Forge is the engine, with the Madhoob front door. Madhoob stops new features. |
| 3. In the product that continues | Write the brief from your first message, link the open tickets, and run one goal that makes the code smaller. |

## ECC: ideas only, no install

ECC (`affaan-m/ECC`, MIT license) has 71 agents, 314 skills and about 30 hooks. I do not recommend an install.

| Reason | Fact |
|---|---|
| It runs on each tool call | About 4 processes per call. Its own test of its edit gate: 45% more turns, no measured gain. |
| It is global | It writes to `~/.claude/settings.json` for all projects. The harness keeps everything in the project. |
| It contradicts our rules | Other commit format, its own planner, and 30,000 to 40,000 tokens of rules beside our 5,000. |
| Its issue list | A hook that used 100% CPU for days, a guard that refused each edit, an updater that filled a disk. |

**Taken as ideas:** the click-path check (Part 2), the tools and risk classes for dead code (Part 1), and the test of a rule before it stays (Part 5).

### Can we take skills from ECC? Yes, a few, and only as optional skills

A skill costs about 80 tokens until an agent opens it, and it adds no hook. So a skill is safe to take. Most of the 314 are not worth it: they are general advice that the model knows already ("React patterns", "coding standards"), or they are for other fields (logistics, health care).

| ECC skill | Take? | How |
|---|---|---|
| `click-path-audit` | Yes | Not as a new skill. Its method goes into the existing browser skill. |
| `database-migrations` | Yes, optional | Off by default. A project with a database turns it on. It covers changes with no downtime and safe rollbacks. |
| `search-first` | Yes, as 3 lines | "Look for an existing tool before you write one" goes into the planning skill. It fights growth of the code. |
| `e2e-testing`, `security-review`, `verification-loop` | No | The harness has its own skills for these, and 2 sets of rules contradict each other. |
| Stack skills (`postgres-patterns`, `nextjs-turbopack`, `golang-testing`, ...) | Per project | Not in the harness. A project copies one into its own skills folder when it needs it. No harness change is necessary. |
| Skills that need ECC hooks (`gateguard`, `continuous-learning`, `strategic-compact`) | No | They do nothing without the hooks. |

### What "continuous learning" in ECC does, and what we have

| | ECC | The harness |
|---|---|---|
| How it learns | A hook records each tool call. A small model reads the record in the background and writes "instincts": short rules with a score. Later they become skills. | At the end of a ticket, the agent writes a project skill for a procedure that repeats or a dead end that it recovered from. 8 such skills exist in this repo. |
| Cost | A process on each tool call, and a model call in the background | None while the agent works |
| Where it lives | Global, outside the project | In the project, in git, visible to you |
| Weak point | It learns noise, and nobody reviews it | It depends on the agent: it learns only when the agent thinks of it |

So yes, we have the same aim with a cheaper method. The gap is the weak point in the last row. Part 5 closes it without a hook: an agent grades past sessions and proposes the fixes, and a repeated correction becomes a check.

## The harness gets smaller, not larger

You asked: simplify by removing, not adding. I agree, and I changed the plan. Rule for this plan: **each harness version ships smaller than the one before**, measured with the `size` command that we built today.

**What I took out of my first draft:** the new folder (now one file that replaces a section of `memory.md`), the new `audit` command (now part of `size`), and the new command for grading sessions (now a procedure in a skill).

**What leaves the harness.** The numbers are from the session records of the last 7 days in the 9 projects.

| Remove | Fact | Saves |
|---|---|---|
| Wiring for hosts that you do not use | Each project carries `.cursor/` and `.opencode/` with their adapters. You use Claude Code and Codex. Install a host only when it is on the machine. | 2 folders and 2 hook files per project |
| Long help text | Agents ran `./factory help` 474 times in 7 days, more than any other command. Cut its output to half. | Tokens in each session |
| Rules with no effect | The agreement is at its limit of 19.9 KB. Test each rule (Part 5), and remove the ones that change nothing. Target: 15 KB. | About 1,200 tokens in each session, and the rules that stay get read |
| 2 skills | Merge `browser` into `browser-qa` (both drive a browser). Make `adopt` optional (it is for a takeover only). | 14 skills become 12 |
| Old decisions | 127 lines in the index, about 37 are no longer true. | The index goes under 100 lines |
| Commands for one-time moves | `memory migrate` and `ticket renumber` did their work once. | 2 commands |
| Scratch files of dead sessions | 25 files in one project's `state/` folder belong to sessions that ended. | Disk only |
| 3 of 4 update backups, old proof files | From Part 1. | 95 MB in one project |

```
NOW                                   AFTER
AGENTS.md (19.9 KB)                   AGENTS.md (15 KB)
.factory/                             .factory/
  cli.mjs  (7,139 lines)                cli.mjs      fewer lines, 2 commands less
  memory.md  (127 index lines)          memory.md    under 100, no "Try it yourself"
  brief.md                              brief.md
                                        verify.md    the recipe and the feature map
  hooks/     (9 files)                  hooks/       7 files
  artifacts/ (95 MB)                    artifacts/   linked proof only
  state/     (4 backups, old scratch)   state/       1 backup, live sessions only
.claude/skills/  (14)                 .claude/skills/  (12, + 1 optional)
.codex/ .cursor/ .opencode/           only the hosts that are on the machine
```

## What you trade: scores out of 10

Higher is better in each row. "Now" is from the measurement of 12 Nov where one exists. "After" is my estimate, not a measurement. Part 5 measures it again.

| Measure | Now | After | Why |
|---|---|---|---|
| "Done" is true for a user | 6 | 8 | The recipe, the feature map and the second agent. This is the largest gain. |
| The product fits your request | 5 | 7 | The request file from today, the smallest design first, the "new user" pass. |
| Clean code base | 3 | 7 | Today nothing removes waste. After, each update and each milestone does. |
| Agents follow the rules | 5 | 7 | A repeated correction becomes a check. A rule with no effect leaves. |
| Speed of a later change | 6 | 7 | Less code and no dead copies to read. |
| Speed to a first result | 6 | 6 | No change. The recipe is saved from the first working slice, so it costs no extra hour. |
| Token cost | 6 | 5 to 6 | The second agent costs about 10 to 15% more per user-facing feature. The shorter help and agreement save about 3 to 5% in each session. |
| Your time | 6 | 7 | Fewer false "done" reports and fewer repeated corrections. More lists to approve in Part 4. |
| Record keeping (less is better) | 4 | 5 | Step lists replace free-form records. The feature map takes the place of a section that exists. |
| Harness is simple | 6 | 7 | No new command, folder or hook. 2 skills, 2 commands, 2 hook files and about 25% of the agreement leave. |

**In one line:** you pay some tokens for the second agent, and you get true "done" reports and a clean code base. If the second measurement does not show the gain, we remove the part that did not earn it.

**The cheapest version,** if you want less cost: Part 1 and the recipe with the feature map only. That gives about two thirds of the quality gain for about one third of the token cost, because the second agent per ticket is the expensive part.

## Open questions, with my recommendation

| # | Question | Recommendation |
|---|---|---|
| 1 | Board ids such as F017 are in 2,126 product files. Remove all? | Remove them from text that a user or a model reads. Keep them in code comments and test names. |
| 2 | orlan-claude has 31,000 lines of course transcripts in `business/`. | **Decided by you on 13 Nov: yes, it moves out of the repo.** A ticket in orlan-claude does it, and you see the list before a deletion. |
| 3 | The second agent per user-facing ticket costs tokens. | Yes, for user-facing tickets only. |
| 4 | A checker on another model family (Codex) at a milestone end? | Yes where Codex is installed. It found 2 things today that I did not. |
| 5 | Order of the parts. | 1, 2, 3, 5, then 4 as each project has time. The test of Part 6 can run at any time. |
| 6 | Forge or Madhoob? | Run the test first. Without it: Forge as the engine, with the Madhoob front door. |
| 7 | ECC: install it? | No. Take the 3 ideas and 1 optional skill. |
| 8 | Full plan or the cheapest version? | Full plan, then measure. Remove what did not earn its cost. |
| 9 | Remove the Cursor and OpenCode wiring from projects that do not use them? This changes your decision of 5 Sep that each host is always installed. | Yes. Keep the code in the harness, install a host only when it is on the machine. |
| 10 | Merge `browser` into `browser-qa`, and make `adopt` optional? | Yes. |
| 11 | A second review tab hangs (the defect of today). Fix it in Part 1? | Yes. Each review gets its own address. |
