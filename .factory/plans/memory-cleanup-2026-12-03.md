# Memory clean-up proposals - 2026-12-03

Round 1 of 1.

The memory index of this project has 130 lines, and every session reads all of them. This page proposes which lines to retire or merge; no memory line changes before you answer.

| | Index lines |
|---|---|
| Now | 130 |
| After, if you approve all proposals | 113 |
| Target | 120 |

## What I decided already, with the reason

- I read each entry in `.factory/memory.md` and `.factory/memory/` directly. I did not run `memory show`, so the "last used" dates stay true. (`memory list` marks 66 lines as not opened for 30 days. That mark alone is not a reason to retire a line.)
- I kept each line about security, credentials, production safety or money, unless a later line clearly replaces it. Examples: D054, D083, D107, D166, D170, D198.
- I kept each rule that the user stated in their own words, unless a later line replaces it. Example: D148 (subagents run on Opus 5.5) stays next to D109 (the harness names no model), because it is the user's rule for this project.
- I kept D215 (the user went to sleep on 2026-12-02). It holds for the session that wrote this page, and it lists what an agent must not do without the user. Retire it in a later review, after that session ends.
- A merge keeps every fact of each line. A merge supersedes the first id with the merged line and retires the other ids with the reason "merged into <new id>". Where a later line already replaced one sentence, the list says so.
- When I was not sure that a line is dead, I kept it.

## Proposals

:::question
Release notes: Do I retire the 4 lines that the code, the help text or a skill already records?

- D187 2026-11-13 - Defaults of B070 round 2: ticket show status, the order of next, edited harness skills - the help text says each one (cli.mjs line 11932: "its status field is the folder of the ticket"; harness-cli SKILL.md line 526: "Order is status rank, then id")
- D202 2026-11-28 - factory review prints an Opened line when the Harness app takes the hand-off - the command prints it (cli.mjs line 10665 and the mirror in madhoob-harness/bin/factory.mjs)
- D207 2026-12-01 - Harness v71: grilling has few rounds and a clear end, status has no hour estimate - the grilling skill (lines 20 and 25: "Round 1 of about 2"), the release table (cli.mjs line 2193) and the status help ("It gives no time estimate") hold it
- D208 2026-12-01 - Harness v72: a scope answer sets the order, not a stop - the grilling skill (line 61: "Build and continue") and goal done --limit (cli.mjs line 7266) hold it

- [ ] Yes - retire the 4 lines
- [ ] Yes, but not all - write the ids to keep in a note
- [ ] No - keep all of them

Recommended: Yes - retire the 4 lines
:::

:::question
Replaced line: Do I retire D182, which the projects column replaces?

- D182 2026-11-13 - App: the Needs you box scrolls inside a capped height - D214 (user, 2026-12-02): the dashboard leaves, and what it held moves into the projects column. The working tree already deletes Dashboard.tsx (not committed yet).

- [ ] Yes - retire D182 (1 line)
- [ ] Yes, but not all - write the ids to keep in a note
- [ ] No - keep all of them

Recommended: Yes - retire D182 (1 line)
:::

:::question
Agent behaviour rules in parts: Do I make 4 merged lines from the 10 lines that each hold a part of one rule?

Merge 1: D010 (2026-08-19, the stop hook is supportive, never an enforcer), D022 (2026-08-06, a Stop hook says a thing once and then stays silent), D163 (2026-11-13, the stop hook names a wait to the user), D164 (2026-11-13, the stop hook pushes open work of its own).
"The stop hook supports, never enforces, and says a thing once [rule]: It reminds an agent that stopped with work left, an agent that continues never hears from it, and a stop from network loss or a closed laptop fires no Stop event (session resume is an app concern). It pushes a session that has its own open work, in-progress included, and no running background job; a running job or subagent is a wait, and the hook then shows the user one line, Waiting on <what>, which the agent does not repeat (F047, B030). Any hook output wakes the agent, so each message is keyed to its situation (ticket plus status) and comes again only when the situation changes or on a later stop of the same kind, the spent-budget message shows once, and the defaults of version 35 are in D149."

Merge 2: D046 (2026-09-02, grill the user up front, while they are present) and D047 (2026-09-02, one approval, at the end of grilling).
"Grill up front, then one approval [rule]: While the user is present, grill, research and check access, grill again, then announce 'grilling done, moving to implementing' so the user can leave, and do not stop later for a question that grilling can ask (user, 2026-09-02). The last round ends with the plan in front of the user: the user says go, the agent announces the handoff and builds, with no second stop for a plan page. Progress reports are a few plain, high-level bullets, printed in the chat and kept as the latest in .factory/progress.md."

Merge 3: D204 (2026-11-30, grilling rounds go in a plan, and grill-me is removed) and D206 (2026-11-30, the harness owns the grilling skill: a round is a plan). D206 replaces the D204 sentence "the vendored grilling skill stays unchanged".
"The harness owns the grilling skill: a round is a plan [decision]: Each grilling round is a plan file of question blocks that the agent opens with ./factory review, and review warns on the chat form of a question (releases 69 and 70, user, 2026-11-30). The skill is no longer an unchanged copy of mattpocock/skills, because a one-line agreement rule lost against the chat format of the skill text; this changes D201 for this one skill, and a new upstream version does not come in by itself. grill-me is removed (it was only a second name for grilling), and update removes an unchanged copy in each project."

Merge 4: D037 (2026-08-31, a vendored CLI edit is mirrored into madhoob-harness/bin/factory.mjs) and D044 (2026-09-01, work proved in one project is not shipped; it says "exactly like the vendored-CLI rule above").
"A harness fix proved in a project comes home in the same session [rule]: An edit to a vendored .factory/cli.mjs is mirrored into madhoob-harness/bin/factory.mjs in the same session, because factory update rewrites a vendored copy that differs (learned on C026 in Agentic-lab). The same holds for hooks, skills and template files: the C026 durability set (board auto-commit hook, compaction recovery hook, commit-msg hook, agents/ folder) was proved in Agentic-lab on 2026-08-31 and never reached the template (B003). This project pushes to the private remote github.com/AliProgrammin/madhoobing-harness, and the old madhoob-harness and madhoobing-harness-ui repositories on GitHub are stale snapshots of 2026-08-10."

- [ ] Yes - supersede D010, D046, D204 and D037 with the 4 merged lines and retire D022, D163, D164, D047, D206 and D044 (10 lines become 4)
- [ ] Yes, but not all - write the ids to keep in a note
- [ ] No - keep all of them

Recommended: Yes - supersede D010, D046, D204 and D037 with the 4 merged lines and retire D022, D163, D164, D047, D206 and D044 (10 lines become 4)
:::

:::question
Review tool and app plans in parts: Do I make 3 merged lines from the 6 lines about the review tool, the redesign and the attention goal?

Merge 1: D200 (2026-11-27, plan review uses the forked plannotator as a submodule) and D210 (2026-12-02, the review page is Interrogator, in a private repository). D210 replaces the "fork" part of D200. One sentence of D210 is not carried: "a single question uses the answer card of the review page, for each agent host" - D214 and the cancelled F119 replaced it with the question tool of the host.
"The plan review tool is Interrogator, in the private repository AliProgrammin/interrogator [decision]: The user chose Plannotator as the ./factory review engine, mounted as the submodule plannotator/ (2026-11-27), with Q1 decision cards and a Something else write-in, the Clean theme with no first-run dialog, no 30 s tab-switch dismiss and auto-close on submit, and the built-in viewer stays as the fallback. For the user it is named Interrogator (page title, app labels, harness text, version 73); our copy is the private repository AliProgrammin/interrogator (not a GitHub fork), and the public fork AliProgrammin/plannotator stays until the user deletes it (user, 2026-12-02). One plan holds all that the user reviews (questions, research, diagrams, mocks) with no separate HTML page, the grilling end question has 'Finalize the plan', the app shows no dock badge, and the agent needs the user only when it truly needs the user."

Merge 2: D203 (2026-11-28, redesign direction: agent in the center, dark IDE, pixel game layer) and D205 (2026-11-30, the redesign is on hold).
"Harness UI redesign is on hold, and this is its direction if it restarts [decision]: On 2026-11-30 the user kept the current app design: do not build variant D or E (D209 lifted the hold for the dashboard only). The direction from the interview of 2026-11-28: the agent terminal fills the center, other features are side sheets on demand, the left rail is projects then their agents, needs-you is a card over the terminal plus a queue for other projects, and a pixel game layer has agents with states, quests with progress bars, day scores, streaks and a world view. The owner rejected 3 mocks (too much costume, not modern, layout not new, too dense); the full text is in madhoobing-harness-ui/PRODUCT.md and the mocks are in .factory/artifacts/design/harness-redesign/."

Merge 3: D209 (2026-12-02, attention and memory plan: 5 changes approved, plan only) and D211 (2026-12-02, go: build all 11 steps and continue). D211 replaces the D209 sentence "no build until the user says so".
"Attention and memory goal (M24): build all 11 steps and continue [decision]: User answers of 2026-12-02: a Waiting-on-you home with notifications that open the session that asked with the context of the work, an answer on the card (later replaced by the question tool of the host, D214), memory rules and limits, a session review at goal end (UI, feature and solution changes, code detail on demand) run on the 4 projects above the memory target, and attention numbers, because the user's attention is scarce in the full harness and the app. The dashboard got 3 mocks first, the agent takes its default after 30 minutes away for choices it can undo and lists them as decided without you, and grilling stays with few rounds before the agent works as long as it can toward the goal. On the final plan page the user said 'Build and continue' for the 11 steps of M24 with no questions between them except the mock selection and the memory proposals of the 4 projects, the name Interrogator goes inside the code of the review tool too, and the agent has the go to push the harness repository (done on 2026-12-02, 491 commits)."

- [ ] Yes - supersede D200, D203 and D209 with the 3 merged lines and retire D210, D205 and D211 (6 lines become 3)
- [ ] Yes, but not all - write the ids to keep in a note
- [ ] No - keep all of them

Recommended: Yes - supersede D200, D203 and D209 with the 3 merged lines and retire D210, D205 and D211 (6 lines become 3)
:::

:::question
Orbit cloud factory rules in parts: Do I make 3 merged lines from the 6 lines about the Orbit factory account, evidence and deployment skills?

Merge 1: D099 (2026-09-11, the Orbit deployment skill stays on the cloud runner) and D100 (2026-09-11, each cloud project gets a Git-ignored deployment skill).
"Cloud deployment skills stay on the runner and Git ignores them [decision]: After a cloud project has its release command and access, the runner gets a project-specific deployment skill that Git ignores, outside shared templates and local agent catalogs (user, 2026-09-11). Orbit uses orbit-release this way; do not configure other projects before their setup, and do not remove other cloud projects without a keep list and a deletion scope."

Merge 2: D059 (2026-09-05, the Factory Orbit user gets the email factory@orbit.app) and D063 (2026-09-05, factory@orbit.app has no mailbox; direct provisioning allowed).
"The Factory Orbit user is factory@orbit.app, with no mailbox [decision]: Plan M6 (.lavish/aipick-plan.html) gave the Factory user this email (2026-09-05). The user confirmed that it has no mailbox and allowed direct account provisioning through the existing database access, with no change to Orbit application code or UI."

Merge 3: D061 (2026-09-05, agents can attach evidence when useful) and D062 (2026-09-05, evidence appears as native attachments in Orbit).
"Agents attach evidence to Orbit tickets as native attachments, when useful [decision]: Media is optional, not required on every ticket (F031). The user chose browser uploads through Orbit's existing UI from a persistent Factory browser on the runner (one-time sign-in), because the API catalog has only attachment.list and attachment.url and Orbit code must not change; Cloud Harness links are not the delivery method. Uploads stay within Orbit's supported types and limits, and the agent reports each rejection."

- [ ] Yes - supersede D099, D059 and D061 with the 3 merged lines and retire D100, D063 and D062 (6 lines become 3)
- [ ] Yes, but not all - write the ids to keep in a note
- [ ] No - keep all of them

Recommended: Yes - supersede D099, D059 and D061 with the 3 merged lines and retire D100, D063 and D062 (6 lines become 3)
:::

## Not checked

- Whether the cloud runner still exists. D113 (2026-10-02) says it is "likely destroyed", but D057, D058, D083, D099, D100 and D166 describe work on it, and factory-bridge/ is still in the repository. I did not read AWS, so I kept all of them. If the cloud factory is over, about 10 more lines can go in a later review.
- Whether the audit overhaul of D196 (milestone M23) is finished. I kept the line.
- The 66 lines not opened for 30 days, one by one. I read them, but I proposed only the ones above.

After you answer, an agent applies only the approved proposals with `./factory memory retire <id> "<why>"` and `./factory memory supersede <id> "<title>" "<text>" --type <type>`.
