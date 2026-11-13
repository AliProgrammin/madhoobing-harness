# Plan: clean projects, a checker that drives the app, and the last editor parts

**Decision asked:** approve 6 parts, in this order. Part 1 is small and can ship today.

| # | Part | What you get | Size |
|---|---|---|---|
| 1 | Clean-up each time | The harness removes its own leftovers and shows the waste of a project as a list | small |
| 2 | A recipe to start and drive each app | "Done" means that an agent saw the feature work as a user | medium |
| 3 | The last editor parts | Problems panel, "Run a command", files open from every panel | medium |
| 4 | One clean-up run in 4 projects | About 34,000 dead lines and 30 MB removed, with your yes per list | small per project |
| 5 | The open work from the earlier investigations | Old decisions retired, sessions graded, the harness review finished | medium |
| 6 | Forge and Madhoob | One product continues, proved by one test | your decision |

## Part 1 - Clean-up each time (harness version 43)

| Change | Detail |
|---|---|
| An update keeps one backup | `factory update` deletes the older update backups. Today each update leaves about 1 MB, and nothing removes it. |
| `./factory audit`, read-only | It uses the dead-code tool of each language (for example knip, vulture), and sorts each finding as safe, careful or risky. One list per kind of waste: tracked files that `.gitignore` excludes, old proof files that no ticket links to, scripts that nothing calls, exact copies, files over 1,500 lines, large binary files, a README that is still the template. It counts and lists. It judges nothing. |
| `./factory audit --fix` | Removes only what is safe: old backups, old proof files with no link, tracked files that are ignored. Everything else stays a list for you. |
| One line in each report | "Waste: 25 files, 1.2 MB: ./factory audit". Only when the count is above 0. |
| A clean-up ticket at each milestone end | `next` proposes one ticket: remove what the audit lists, tests stay green, the size number goes down. |
| Board ids in product text | The existing check also reads strings in source code: help text and text that goes to a model. |

## Part 2 - A recipe to start and drive each app (harness version 44)

This is the best idea in pstack (Lauren Tan, MIT license). We take the idea and write our own text.

| Change | Detail |
|---|---|
| `.factory/verify/` in each project | How to start the app from zero, a health check, how to drive it, what counts as proof, how to stop it. Written once by the agent, and valid only after one real run. |
| A feature map | One short file per feature, from the user's view: how to get to it, how to use it, known traps. The blind checker reads it and still does not see the build details. |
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
| 9 Nov: grade past sessions against a rubric | Decided, not built | One command gives an agent a sample of past sessions and a rubric. The result is a list of skill fixes, as tickets. |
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

## Open questions, with my recommendation

| # | Question | Recommendation |
|---|---|---|
| 1 | Board ids such as F017 are in 2,126 product files. Remove all? | Remove them from text that a user or a model reads. Keep them in code comments and test names. |
| 2 | orlan-claude has 31,000 lines of course transcripts in `business/`. | Move the folder out of the repo. It is not product. You decide. |
| 3 | The second agent per user-facing ticket costs tokens. | Yes, for user-facing tickets only. |
| 4 | A checker on another model family (Codex) at a milestone end? | Yes where Codex is installed. It found 2 things today that I did not. |
| 5 | Order of the parts. | 1, 2, 3, 5, then 4 as each project has time. The test of Part 6 can run at any time. |
| 6 | Forge or Madhoob? | Run the test first. Without it: Forge as the engine, with the Madhoob front door. |
| 7 | ECC: install it? | No. Take the 3 ideas. |
