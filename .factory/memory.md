# Memory

Decisions that stay true after the task that produced them. Read the Index at the start of a session. Open an entry with `factory memory show <id>` when a ticket touches it. Write a decision the moment the user makes one with `factory memory add`.

## Index

One line per live decision, newest last. Generated: `factory memory index` rebuilds it. `factory memory supersede` and `factory memory retire` remove a line.

- D004 2026-09-05 - Preserve the working host when fixing another host
- D005 2026-09-05 - Check memory and the working baseline before a fix
- D010 2026-08-19 - The stop hook is supportive, never an enforcer
- D011 2026-08-19 - Proof rounds converge by triage and a cap
- D013 2026-08-05 - The agent owns a ticket the whole way to done
- D014 2026-08-05 - next orders by id, not by milestone
- D018 2026-08-09 - AGENTS.md is the agreement; CLAUDE.md is the doorway
- D019 2026-08-08 - Some skills ship with the harness without being part of it
- D021 2026-08-06 - A question ends the turn
- D022 2026-08-06 - A Stop hook says a thing once and then stays silent
- D023 2026-08-06 - The agent orchestrates; the harness does not schedule it
- D026 2026-08-05 - Skills live in .claude/skills/
- D028 2026-08-22 - Skill-drift reconciliation ships as a copyable prompt, not a runner
- D029 2026-08-24 - A ticket can wait on a person, and that is the only prose-free stop
- D030 2026-08-24 - An order that matters lives in blocked-by, never in the body
- D031 2026-08-24 - Every word a person reads is Simplified Technical English
- D032 2026-08-24 - A skill that is not optional is not a choice, so update installs it
- D033 2026-08-28 - Automic Vault is uninstalled, and the secrets skill is retired from the harness
- D034 2026-08-28 - A skill that leaves the harness goes into RETIRED, it is not just deleted
- D035 2026-08-28 - Drift is asked for, not only reported at the toggle
- D036 2026-08-28 - The board lock releases only if it still owns the lock
- D037 2026-08-31 - A vendored CLI edit is mirrored into madhoob-harness/bin/factory.mjs in the same
- D038 2026-08-31 - All memory lives in the project's memory.md, never in Claude's built-in memory
- D039 2026-09-01 - The harness runs on itself
- D041 2026-09-01 - All four hosts in the first pass
- D042 2026-09-01 - MCP cannot carry the enforcement half
- D044 2026-09-01 - Work proved in one project is not shipped
- D045 2026-09-02 - A skill is the harness's only when its own SKILL.md carries harness: true
- D046 2026-09-02 - Grill the user up front, while they are present: grill, research and check access,
- D047 2026-09-02 - One approval, at the end of grilling: the last grill round ends with the plan in
- D048 2026-09-02 - Cut the ceremony, keep the harness
- D050 2026-09-03 - A ticket carries its proof
- D053 2026-09-05 - An attached file is part of the requirement
- D054 2026-09-05 - The factory may push to main
- D055 2026-09-04 - decision - the factory never shares a checkout with a person
- D057 2026-09-04 - decision - the Harness app gets a web mode served from the VM: the same React page, a N...
- D058 2026-09-05 - decision - one Orbit project, AIPick, under the Beyon workspace, is the factory's only...
- D059 2026-09-05 - decision - the Factory Orbit user gets the email factory@orbit.app
- D060 2026-09-05 - decision - factory features belong in the bridge or cloud Harness
- D061 2026-09-05 - decision - agents need the ability to attach selected images, videos, or other evidence...
- D062 2026-09-05 - decision - evidence must appear as native attachments in Orbit
- D063 2026-09-05 - the user confirmed factory@orbit.app has no mailbox and authorized direct account provi...
- D064 2026-09-05 - the user requires the orchestrator to wait for its own running agents and renders, coll...
- D069 2026-09-05 - Codex hook trust is the user's step
- D070 2026-09-05 - The .factory name stays
- D072 2026-09-05 - OpenCode runs the engine inside its own binary
- D073 2026-09-05 - goal done is the agent's end of a goal; pause is the user's stop
- D074 2026-09-05 - Tickets are vertical slices, never layers
- D080 2026-09-07 - The in-app mark and the web favicon are the whole Dock icon
- D083 2026-09-07 - The runner ships Orbit to production from main on the user's ship
- D089 2026-09-08 - Show full URLs in Codex replies
- D099 2026-09-11 - Orbit deployment skill stays on the cloud runner
- D100 2026-09-11 - Each cloud project gets a Git-ignored deployment skill
- D105 2026-09-12 - The verify receipt command runs the checks itself
- D107 2026-10-01 - Agents may store secrets in credentials.md
- D108 2026-10-01 - Continue means all active milestones
- D109 2026-10-01 - The main agent picks subagent models
- D111 2026-10-02 - Project files and previews live on a separate content origin
- D113 2026-10-02 - No cloud runner to configure
- D126 2026-10-20 - A usage limit never stalls the work
- D127 2026-10-20 - Board and terminal split collapses
- D129 2026-10-20 - A freed ticket returns to its own session
- D130 2026-10-23 - Artifacts sort and age filter
- D131 2026-10-24 - Pages open in the app browser, enforced
- D132 2026-10-24 - Artifacts read the whole project
- D139 2026-11-07 - A UI gets a mock at once, before approval
- D141 2026-11-08 - memory.md has an index, retire and an archive
- D143 2026-11-08 - Heavy checks run on dev or staging first, else in the laptop queue
- D145 2026-11-11 - The new editor follows mock A (classic), with change tracking
- D148 2026-11-12 - Subagents run on Opus 5.5, not on Fable 5.2
- D149 2026-11-12 - Defaults of the stop hook in harness version 35
- D153 2026-11-12 - The Files editor saves on Cmd+S, not on blur
- D154 2026-11-12 - The Files editor names the agent of an uncommitted edit from its transcript
- D155 2026-11-13 - The harness keeps a product small and close to the brief
- D156 2026-11-13 - The Changes view groups by ticket, by agent or by author
- D157 2026-11-13 - The harness cleans up after itself each time
- D158 2026-11-13 - Content that is not product leaves the product repo, and agents know the kinds of waste
- D160 2026-11-13 - The editor runs the light checks of a project, one at a time, on a click
- D161 2026-11-13 - A file path on the Board, in Artifacts and in Source Control has an Open in the editor action
- D163 2026-11-13 - The stop hook names a wait to the user; the agent does not repeat it
- D164 2026-11-13 - The stop hook pushes open work of its own; a running job is a wait
- D165 2026-11-13 - A verifier writes its findings as it goes; the parent collects them
- D166 2026-11-13 - The user's own Orbit checkout is never touched
- D167 2026-11-13 - M7 answers from the plan review
- D168 2026-11-13 - Do not claim prompt changes provide runtime enforcement
- D169 2026-11-13 - Nothing is installed globally
- D170 2026-11-13 - Never quit, restart or reinstall the Harness app without the user's go
- D172 2026-11-13 - The harness stands alone; the app is optional and depends on it
- D173 2026-11-13 - One engine, one adapter per host
- D174 2026-11-13 - Optional project panels start closed
- D175 2026-11-13 - The marketing template is general and reuses the shared harness
- D176 2026-11-13 - The board filters by one or more milestones
- D177 2026-11-13 - Each skill owns the agreement text it needs
- D178 2026-11-13 - Review gates are a per-project switch
- D179 2026-11-13 - A scaffolded file names no skill that the project did not choose
- D180 2026-11-13 - The default skills of a new project are an app preference
- D181 2026-11-13 - App: tickets in review are approved on the board, not in Artifacts
- D182 2026-11-13 - App: the Needs you box scrolls inside a capped height
- D183 2026-11-13 - App: a markdown file opens in preview, one pane at a time
- D184 2026-11-13 - App: the mouse wheel in the dock goes to the terminal program
- D185 2026-11-13 - App: an older project harness asks at the door
- D186 2026-11-13 - Host wiring only for the hosts that a project uses
- D187 2026-11-13 - Defaults of B070 round 2: ticket show status, the order of next, edited harness skills
- D189 2026-11-13 - App: a pinch in the browser panel magnifies, it does not change the zoom level
- D190 2026-11-13 - The harness tells the user when a feature is ready to try
- D192 2026-11-15 - Leaving counts as the handoff, and each independent ticket gets its own agent
- D193 2026-11-16 - A question with a default holds no work
- D194 2026-11-17 - No desk: the report says what was finished
- D195 2026-11-18 - No code in a Bash heredoc
- D196 2026-11-20 - Audit overhaul: 5-phase harness, Changes feed, Lean Tasks, Harness Plannotator
- D197 2026-11-22 - Remote checks enforcement: checks: remote in .factory/config
- D198 2026-11-25 - Intentional hard gates and guidelines
- D199 2026-11-25 - Board routing stays source-blind; explicit audit commands inspect on demand
- D200 2026-11-27 - Plan review uses forked AliProgrammin/plannotator as plannotator/ submodule
- D201 2026-11-27 - Harness v66 vendors verbatim upstream skills and integrates Plannotator in Harness UI
- D202 2026-11-28 - factory review prints an Opened line when the Harness app takes the hand-off
- D203 2026-11-28 - Harness UI redesign direction: agent in the center, modern dark IDE with a large pixel game layer
- D204 2026-11-30 - Grilling rounds go in a plan, and grill-me is removed
- D205 2026-11-30 - Harness UI redesign is on hold: the current design stays
- D206 2026-11-30 - The harness owns the grilling skill: a round is a plan
- D207 2026-12-01 - Harness v71: grilling has few rounds and a clear end, status has no hour estimate
- D208 2026-12-01 - Harness v72: a scope answer sets the order, not a stop
- D209 2026-12-02 - Attention and memory plan: 5 changes approved for the board, plan only
- D210 2026-12-02 - The plan review page is Interrogator, in a private repository, and it is the one place to review
- D211 2026-12-02 - Go for the attention and memory goal: build all 11 steps and continue, rename inside the code, push allowed
- D213 2026-12-02 - Lint against slop: install the 2 ready skills as they are, plus one small skill of our own
- D215 2026-12-02 - User went to sleep on 2026-12-02: decide yourself for the rest of this session
- D216 2026-12-02 - The review tool runs from a stable copy, never from its working folder [rule]
- D217 2026-12-03 - The projects column is reversed: the dashboard and the old workspace layout are back
- D218 2026-12-04 - Questions go to one page for each project in Interrogator, and only for 7 reasons
- D219 2026-12-04 - The 140 old waits went through the gate on 2026-12-04: 64 cards, 76 closed
- D220 2026-12-04 - The lint pilot ends with its default: the lint stays in the harness repository only, with no rule changed
- D221 2026-12-04 - Fewer questions: cards get Yes, No and Not yet, and the usual answers are known before the build
- D222 2026-12-04 - The harness-dream skill: the user starts it, readers use the Sonnet model, and it only proposes
- D223 2026-12-04 - A card reference travels with the answer, and an open question page does not change
- D224 2026-12-04 - Dream run 1 approved: clear tickets, proof on request, where are we, a small milestone check, a known-scope mode
- D225 2026-12-04 - Start a review page as a tracked background job, so the session wakes when the user sends it [correction]
- D226 2026-12-05 - Dream run 2 approved: the review pile, one card for an expired login, a limit of 3 milestones, a memory with 2 shelves
- D227 2026-12-05 - Design after 3 checks: a ticket in review has 2 states, a login is checked only on request, the memory sort moves exact copies only
- D228 2026-12-05 - Harness optimization plan approved (2026-12-05)
- D229 2026-12-08 - Question cards carry real context, real choices and a recommendation; risky cards never answer themselves
- D230 2026-12-08 - A new screen starts as gray wireframes in rounds

## Entries

### D004 - 2026-09-05 - Preserve the working host when fixing another host

**Preserve the working host when fixing another host.** The user confirms Claude Code did not have the reported early-stop problem; Codex did. B010 changed Claude-specific wording too broadly. B011 must preserve Claude's established Stop-hook and background-notification flow, restore the unnecessary Claude-specific changes, and target Codex's wait/result behavior. Shared AGENTS.md carries common goals and completion criteria, not one host's wake-up mechanism. This narrows the earlier same-day cross-runtime wait decision and follows the 2026-09-01 thin-adapter decision.

### D005 - 2026-09-05 - Check memory and the working baseline before a fix

**Check memory and the working baseline before a fix.** Before behavioral changes, identify relevant decisions, the failing host, the working hosts, and the exact failing case. Trace shared files and generated copies before editing. Put preservation of working behavior in the ticket's Done when list and run its regression checks. A passing general test suite does not prove a host-specific wait flow. Do not replace or extend another host's behavior without evidence that the change is needed.

### D010 - 2026-08-19 - The stop hook is supportive, never an enforcer

**The stop hook is supportive, never an enforcer.** Its whole job is reminding an
  agent that stopped for no reason that work remains; an agent that continues on its own never
  hears from it. Stops caused by network loss or a closed laptop fire no Stop event and are out of
  any hook's reach - session auto-resume is an app concern, filed as a ticket.

### D011 - 2026-08-19 - Proof rounds converge by triage and a cap

**Proof rounds converge by triage and a cap.** A verifying round files a must-fix
  ticket only for a defect that breaks a ticket's "Done when"; minor findings are parked as bullets
  under "## Parked findings" in the milestone's own file (never as ticket files, so `next` cannot
  serve them; milestone-less work parks into `.factory/milestones/M000-parked-findings.md`), for
  the user to promote. At most two proof-fix rounds per milestone, recorded as "Proof rounds: N" in
  the milestone file, then the agent parks what remains, reports it, and moves on or hands back.
  Chosen over gating every new milestone on the user, which was rejected for costing the autonomy
  the harness exists for. Reason: marketing-folder ran proof -> tickets -> proof for three
  milestones (M6-M8), filing 17 tickets while closing 0.

### D013 - 2026-08-05 - The agent owns a ticket the whole way to done

**The agent owns a ticket the whole way to `done`.** No human moves the board. This
  removed a deadlock where `blocked-by` was satisfied only by `done/` while `done/` required a
  human, so the loop stalled on its first blocked chain.

### D014 - 2026-08-05 - next orders by id, not by milestone

**`next` orders by id, not by milestone.** A milestone groups related tickets, like an
  epic; it is not a priority. Ordering by it parked every milestone-less ad-hoc ticket behind an
  entire epic. Tickets are the unit of work and never need a milestone.

### D018 - 2026-08-09 - AGENTS.md is the agreement; CLAUDE.md is the doorway

**AGENTS.md is the agreement; CLAUDE.md is the doorway.** Claude Code loads
  `CLAUDE.md` and never `AGENTS.md`, so a project carrying only AGENTS.md hands its working
  agreement to Codex and hands Claude nothing - which is exactly what happened in a real project,
  where the agent read AGENTS.md as a file *about* the repo and never applied it. `create` and
  `init` now write a `CLAUDE.md` holding one documented import line, so both read the same single
  copy. Where a project already has its own AGENTS.md, that file stays untouched and the harness
  agreement goes to `.factory/working-agreement.md`, with one appended pointer so non-Claude agents
  find it too. Duplicating the agreement into both files was the alternative and was rejected:
  two copies drift.

### D019 - 2026-08-08 - Some skills ship with the harness without being part of it

**Some skills ship with the harness without being part of it.** The loop is grill ->
  plan-review -> harness-cli -> verify, and AGENTS.md lists those because an agent needs them to
  work here. Others are good work an agent should have to hand and nothing in the loop calls -
  `security-check` is the first - so they live in `.claude/skills/` and stay out of the AGENTS.md
  list. Two reasons: the list is always-loaded context and every line costs on every turn, and a
  skill nothing routes to is invoked when the user asks for it by name. Expect this set to grow;
  the test for adding a line to AGENTS.md is whether the loop breaks without it.

### D021 - 2026-08-06 - A question ends the turn

**A question ends the turn.** The agent takes every other ticket first, and once the
  user's answer is the only thing left it asks and stops: their reply is what restarts it. In
  project7 it asked for approval of a mock, built the whole backend behind it, then had nothing left
  and filled thirty minutes with "Waiting." The `next` hint for a ticket already taken now names
  what it is waiting on before it names the move, because "move it to done" alone read as permission
  to close work the user owns.

### D022 - 2026-08-06 - A Stop hook says a thing once and then stays silent

**A Stop hook says a thing once and then stays silent.** `additionalContext` reads as
  non-blocking and is still a continuation: any output wakes the agent again. A ticket parked in
  `in-review` awaiting the user's approval therefore drew 162 identical nudges over 30 minutes, each
  answered "Waiting." The hook now keys its message to the situation (ticket plus status) and
  repeats only when that changes, and the spent-budget message is announced once rather than every
  turn. Silence is the only real way to let a turn end.

### D023 - 2026-08-06 - The agent orchestrates; the harness does not schedule it

**The agent orchestrates; the harness does not schedule it.** Delegation and
  verification are the agent's judgement, not a rule keyed to tickets or milestones. It stops to
  verify wherever being wrong would be expensive to discover later, and the only fixed rule is that
  nothing is reported done until it has been verified. The CLI names the moment a milestone closes
  and suggests; it never commands.

### D026 - 2026-08-05 - Skills live in .claude/skills/

**Skills live in `.claude/skills/`.** A bare `skills/` folder is loaded by nothing.

### D028 - 2026-08-22 - Skill-drift reconciliation ships as a copyable prompt, not a runner

**Skill-drift reconciliation ships as a copyable prompt, not a runner.** When a
  project still contradicts a skill it turned off, the harness offers a generated, goal-based prompt
  the user copies into an agent. It does not launch a session itself: owning a session is a bigger
  thing than this feature. The scan reads tracked source, docs and README as well as the board,
  because a README step is what an agent reads when it looks for how to do something.

### D029 - 2026-08-24 - A ticket can wait on a person, and that is the only prose-free stop

**A ticket can wait on a person, and that is the only prose-free stop.** `blocked-by`
  names tickets only, so a real human dependency - a credential, an account, a product decision -
  had nowhere to live, and the agent expressed it by ending its turn while the stop hook fought it.
  `./factory ticket wait <id> "<what>"` records it where `next` and the hook both read it. Any
  `ticket move` clears it, because the move is the proof the wait ended.

### D030 - 2026-08-24 - An order that matters lives in blocked-by, never in the body

**An order that matters lives in `blocked-by`, never in the body.** A ticket carrying
  "sequence this after B053" with `blocked-by: []` is how an agent talks itself out of buildable
  work: it wrote the note, then obeyed it. `next` reports the contradiction when it hands the ticket
  out, and `./factory ticket block` is the fix it names.

### D031 - 2026-08-24 - Every word a person reads is Simplified Technical English

**Every word a person reads is Simplified Technical English.** Enforced per project,
  not globally: `.claude/output-styles/simple-english.md` plus `"outputStyle"` in the project's
  settings.json, so it reaches every session in a harness project and nothing else. A project that
  names a different output style keeps its own - that is the off switch. No linter can prove
  compliance; `lint.mjs` measures the mechanical subset and the rest is judgment.

### D032 - 2026-08-24 - A skill that is not optional is not a choice, so update installs it

**A skill that is not optional is not a choice, so `update` installs it.** An optional
  skill that is absent is one the user turned off and stays off. Without this rule a project adopted
  before a required skill existed reads an agreement naming a folder that is not there.

### D033 - 2026-08-28 - Automic Vault is uninstalled, and the secrets skill is retired from the harness

**Automic Vault is uninstalled, and the `secrets` skill is retired from the harness.**
  The product decision is the user's: the tool is gone from this machine, so a skill teaching it
  teaches a command that does not exist.

### D034 - 2026-08-28 - A skill that leaves the harness goes into RETIRED, it is not just deleted

**A skill that leaves the harness goes into `RETIRED`, it is not just deleted.**
  Keywords live in a skill's own frontmatter, so deleting the folder deletes the only record of
  what it taught - and a project still naming the tool goes silent exactly when it most needs
  telling. `RETIRED` keeps the name, the date, the reason, the keywords and what replaces it.
  It is what `skills drift` reports against, and it is what lets the pre-marker migration lift a
  retired skill's old section out of an agreement.

### D035 - 2026-08-28 - Drift is asked for, not only reported at the toggle

**Drift is asked for, not only reported at the toggle.** `./factory skills drift`
  runs the scan on demand, `update` reports it, and the app's skills panel reads it when it opens.
  Reporting only at the moment a skill is switched off missed every project that drifted before
  the scan existed, which is all of them.

### D036 - 2026-08-28 - The board lock releases only if it still owns the lock

**The board lock releases only if it still owns the lock.** `withBoardLock`
  released twice - once in `finally`, once from the exit handler - and the exit handler ran after
  the next writer had already taken the lock, so it deleted theirs. Two writers then allocated the
  same ticket id. Found as an intermittent failure in the 8-parallel test; a 24-writer test now
  covers it.

### D037 - 2026-08-31 - A vendored CLI edit is mirrored into madhoob-harness/bin/factory.mjs in the same

**A vendored CLI edit is mirrored into `madhoob-harness/bin/factory.mjs` in the same
  session.** `factory update` rewrites a vendored copy that differs from the source, so a feature
  added only in a project's `.factory/cli.mjs` dies on the next update. Learned on C026 in
  Agentic-lab, where `ticket checks`, the `## Commits` rewrite and `agent start/done` landed in the
  vendored copy first. This whole project pushes to the private remote
  `github.com/AliProgrammin/madhoobing-harness` - one repo; the old `madhoob-harness` and
  `madhoobing-harness-ui` repos on GitHub are stale August-10 snapshots.

### D038 - 2026-08-31 - All memory lives in the project's memory.md, never in Claude's built-in memory

**All memory lives in the project's memory.md, never in Claude's built-in memory
  folder.** The user's call: one visible, git-tracked file per project. The global CLAUDE.md now
  carries the rule, and the one built-in memory that existed was migrated here and deleted.

### D039 - 2026-09-01 - The harness runs on itself

**The harness runs on itself.** This repository had no board, so the work that fixes
  the loop had nowhere to live and the loop could not supervise it. `factory init` was run here and
  the root `memory.md` moved into `.factory/memory.md`, because two decision logs is drift.

### D041 - 2026-09-01 - All four hosts in the first pass

**All four hosts in the first pass** - Claude Code, Codex, Cursor CLI and OpenCode.
  The user's call. Codex, Cursor and OpenCode are all installed on this machine and all three can
  steer a stopped agent, verified by research on the day.

### D042 - 2026-09-01 - MCP cannot carry the enforcement half

**MCP cannot carry the enforcement half.** It is reactive by normative rule: a server
  answers the model and never drives it, and the current revision closed the remaining server-push
  channels. MCP can expose board commands as tools, which buys discovery, not enforcement. A model
  can decline to call a tool. It cannot decline a Stop hook.

### D044 - 2026-09-01 - Work proved in one project is not shipped

**Work proved in one project is not shipped.** The whole C026 durability set - the
  board auto-commit hook, the compaction recovery hook, the commit-msg hook and the `agents/`
  folder - was built and verified in Agentic-lab on 2026-08-31 and never reached the harness
  template, so every project created after it lacked all of it. The CLI half did come home, which
  is what hid the gap. Filed as B003. Carry a fix to the harness in the same session that proves
  it, exactly like the vendored-CLI rule above.

Not for: ticket status, progress summaries, debug logs, or temporary notes. Those live in `tickets/`.

### D045 - 2026-09-02 - A skill is the harness's only when its own SKILL.md carries harness: true

A skill is the harness's only when its own SKILL.md carries `harness: true`. Folder
  names decide nothing. A same-named skill with no stamp is the project's, every command keeps
  it, and every command says so (`kept` in update, `yours` in skills list). B004.

### D046 - 2026-09-02 - Grill the user up front, while they are present: grill, research and check access,

Grill the user up front, while they are present: grill, research and check access,
  grill again, then announce "grilling done, moving to implementing" so they can leave. Do not
  stop later for a question that grilling could have asked. Report progress to the user now and
  then in a few plain, high-level bullets: what they asked for and where it stands. Less technical
  than a ticket.

### D047 - 2026-09-02 - One approval, at the end of grilling: the last grill round ends with the plan in

One approval, at the end of grilling: the last grill round ends with the plan in
  front of the user, they say go, the agent announces the handoff and builds. No second stop for
  a plan page. Progress report when a ticket finishes: a few plain bullets, printed in the chat
  and kept as the latest in `.factory/progress.md`.

### D048 - 2026-09-02 - Cut the ceremony, keep the harness

Cut the ceremony, keep the harness. Blind verification only at a milestone end or
  before a push, never per ticket. One agent for one ticket under an hour; subagents only for work
  that truly runs side by side. Then measure one milestone: if the median ticket is not under
  20 minutes, the user pulls the plug with numbers.

### D050 - 2026-09-03 - A ticket carries its proof

A ticket carries its proof. A `## Evidence` section, same shape as Checks and Commits,
  one dated line per file: path and what it shows. On a move to review or done the CLI links any
  file under `.factory/artifacts/` whose name carries the ticket id; `ticket evidence <id> <path>
  "<what>"` adds the rest. A git-ignored file is marked local only. Milestones get the same section.
  The app renders it under Checks: images inline, a video player, a link for a report.

### D053 - 2026-09-05 - An attached file is part of the requirement

**An attached file is part of the requirement.** A screenshot, design or PDF on an
  AIPICK ticket now reaches the agent as a real file: the bridge downloads every READY attachment
  into `<checkout>/.factory/inbox/<ORBIT-KEY>/` and names each path in the typed brief (F032). Write
  the requirement in words as well; a picture adds to the text, it does not replace it.

### D054 - 2026-09-05 - The factory may push to main

**The factory may push to main.** The user removed the `git push to main or master`
  rule from `.factory/hooks/cloud-guard.mjs`: "allow it to push to main, no need for the hook in the
  cloud version". A branch is recoverable, and a cloud session that cannot push cannot ship. Asked
  and confirmed: only that rule came off. `git push --force`, `rm -rf` outside the project, DROP
  TABLE, DROP DATABASE, TRUNCATE, `terraform destroy`, `sst remove` and a prod stage name are all
  still refused. The default is unchanged - the bridge still tells the agent to build on a branch -
  so a merge happens when someone asks for one. This reverses the earlier "you merge the branch
  yourself" line in the bridge README, which is now corrected.

### D055 - 2026-09-04 - decision - the factory never shares a checkout with a person

decision - the factory never shares a checkout with a person. Each factory project gets its own clone or worktree, and the harness hooks in cloud mode apply there alone. On the Mac the Orbit loop was stopped (bridge, session, ttyd) and `Projects/orbit` was set back to `mode: local` after the factory collided with the user's own session. See M4 parked findings.

### D057 - 2026-09-04 - decision - the Harness app gets a web mode served from the VM: the same React page, a N...

decision - the Harness app gets a web mode served from the VM: the same React page, a Node server, projects only from one fixed folder on the VM (`/home/ubuntu/projects`), no folder dialogs. Access is one https link (CloudFront in the work account, no domain needed) with a password login set once through a setup token. The user runs nothing on their side. Milestone M5.

### D058 - 2026-09-05 - decision - one Orbit project, AIPick, under the Beyon workspace, is the factory's only...

decision - one Orbit project, AIPick, under the Beyon workspace, is the factory's only inbox. The user decides what the factory picks up by filing the ticket there; no other Orbit project is polled. The bridge routes each AIPick ticket to the right set-up codebase on the runner. A project-per-project wiring in Orbit is not wanted.

### D059 - 2026-09-05 - decision - the Factory Orbit user gets the email factory@orbit.app

decision - the Factory Orbit user gets the email factory@orbit.app. Plan M6 approved on the page `.lavish/aipick-plan.html`.

### D060 - 2026-09-05 - decision - factory features belong in the bridge or cloud Harness

decision - factory features belong in the bridge or cloud Harness. Do not change Orbit code, UI, or schema to support the factory. Use Orbit's existing interfaces for AIPick tickets, comments, and attachments. This supersedes permission to change Orbit for factory integration or proof runs. Keep codebase setup and repository and staging configuration outside Orbit. Existing Orbit fields stay as they are unless the user separately requests their removal.

### D061 - 2026-09-05 - decision - agents need the ability to attach selected images, videos, or other evidence...

decision - agents need the ability to attach selected images, videos, or other evidence when useful. Media is optional, not mandatory for every ticket. F031 records this work. Live preflight found only attachment.list and attachment.url in Orbit's API catalog despite attachments:write on the token; an upload transport must respect the no-Orbit-changes boundary.

### D062 - 2026-09-05 - decision - evidence must appear as native attachments in Orbit

decision - evidence must appear as native attachments in Orbit. The user chose browser uploads through Orbit's existing UI. Prepare a persistent Factory browser on the runner for one-time sign-in. Cloud Harness links are not the evidence delivery method. Keep uploads within Orbit's existing supported types and limits, and report any rejection.

### D063 - 2026-09-05 - the user confirmed factory@orbit.app has no mailbox and authorized direct account provi...

the user confirmed factory@orbit.app has no mailbox and authorized direct account provisioning through existing database access. Set up access for the existing Factory account without email delivery. Keep Orbit application code and UI unchanged.

### D064 - 2026-09-05 - the user requires the orchestrator to wait for its own running agents and renders, coll...

the user requires the orchestrator to wait for its own running agents and renders, collect their results, and finish review before ending the task. The prior instruction to end the turn when only an agent wait remains is superseded. Apply the completion rule across Claude Code, Codex, and OpenCode without assuming shared hook support. Clarified later the same day: Claude already worked. Preserve its host-specific flow; do not apply Codex waiting mechanics to Claude. See the current preservation decisions at the top and B011.

### D069 - 2026-09-05 - Codex hook trust is the user's step

**Codex hook trust is the user's step.** Codex runs a hook only after a person trusts it with `/hooks`, and an edit to the script invalidates that trust. An untrusted hook does not fire and says nothing. The harness does not bypass this; `--dangerously-bypass-hook-trust` is for a scratch proof only. Proved live on codex-cli 0.153.4: the Stop hook blocks, Codex continues and does the board work, the budget of 6 ends a stalled loop, and `./factory pause` wins.

### D070 - 2026-09-05 - The .factory name stays

**The `.factory` name stays.** Factory AI's droid CLI also uses a `.factory` folder. We do not use that tool, so the collision is accepted and recorded rather than migrated.

### D072 - 2026-09-05 - OpenCode runs the engine inside its own binary

**OpenCode runs the engine inside its own binary.** There `process.execPath` is `opencode`, not node, so the engine hands the CLI to the node on PATH when the runtime is not node or bun. The idle event that ends a pushed turn arrives before the prompt call returns, so the plugin never waits on that call. A one-shot `opencode run` exits before the pushed turn starts: the plugin needs the app or `opencode serve`. Proof: `.factory/artifacts/F004-opencode-live.txt`.

### D073 - 2026-09-05 - goal done is the agent's end of a goal; pause is the user's stop

**`goal done` is the agent's end of a goal; `pause` is the user's stop.** The blind verification found Codex and OpenCode agents running `./factory pause` to end a push for work outside their goal, because nothing else told the hook the goal was over. `./factory goal done "<summary>"` now writes a per-session marker the engine allows on, and puts the summary in progress.md. `pause` records the session that set it and `next` names it on resume. (B012)

### D074 - 2026-09-05 - Tickets are vertical slices, never layers

**Tickets are vertical slices, never layers.** The user asked, after Matt Pocock's tracer-bullets clip, whether the harness cuts work vertically. It did so by habit and had no written rule. Now the grill skill's ticket step and the harness-cli ticket format say it: a ticket crosses every layer it needs and ends in something a person can see or run, the first slice is the thinnest path, and a ticket named after a layer is the smell.

### D080 - 2026-09-07 - The in-app mark and the web favicon are the whole Dock icon

The user saw the head crop as cut off on 2026-09-07. The mark in the top bar and the favicon are now the Dock icon itself, the whole octopus in its rounded square, rendered at mark size by scripts/make-icon.mjs. One icon everywhere.

Supersedes: D079

### D083 - 2026-09-07 - The runner ships Orbit to production from main on the user's ship

Decided 2026-09-07. factory-door was merged into main and pushed the same day, so main is Orbit's production source: commit 78ea914 is on it. The session on the runner builds Orbit's image and restarts the ECS services in orbit-prod when the user says ship on a ticket, through the instance role factory-runner-role and nothing else. Every deploy tags the image with the commit and as latest, so a rollback is a retag of an older image as latest and a restart. An image rollback does not undo a database migration.

Supersedes: D082

### D089 - 2026-09-08 - Show full URLs in Codex replies

The user wants full copyable URLs and actual login steps, not URLs hidden behind Markdown labels. Apply this preference in personal Codex instructions. Distinguish documentation links from real account login URLs.

### D099 - 2026-09-11 - Orbit deployment skill stays on the cloud runner

The user wants cloud Orbit agents to use orbit-release through a cloud-only skill. Do not install this skill in local agent catalogs or shared templates. Do not remove other cloud projects without resolving the keep list and deletion scope.

### D100 - 2026-09-11 - Each cloud project gets a Git-ignored deployment skill

After a cloud project has its release command and access set up, create a project-specific deployment skill on that runner and ignore it in Git. Keep it out of shared templates and local setups. Apply to Orbit now; do not configure other projects before their setup.

### D105 - 2026-09-12 - The verify receipt command runs the checks itself

The user chose that ./factory verify run executes each named check, records the real exit codes, the full commit, the worktree hash and the environment, and writes the repository-wide receipt. This replaces the rule that the CLI never runs checks: it runs a check only when the agent asks for a receipt. A caller-reported receipt is weaker proof, and M10 showed the reminder needs a trusted anchor.

### D107 - 2026-10-01 - Agents may store secrets in credentials.md

When the user tells it to, an agent stores a secret the user pasted in .factory/credentials.md. The file stays gitignored and is never committed or pushed. The agent never prints the value. This replaces the rule that agents never write credentials.md. Why: the old rule cost hours in orlan-claude (npm token) and Agentic-lab, and the user overrode it there (D094, D159).

### D108 - 2026-10-01 - Continue means all active milestones

When the user says cont or continue, the session goal is every active milestone on the board, not only the last ticket. Why: agents read cont too narrowly and stopped with work left (orlan-claude, igrafx-trial).

### D109 - 2026-10-01 - The main agent picks subagent models

The harness hard-codes no model names. The orchestrator picks the model and effort for each subagent by the risk and size of the work, in whatever runtime it runs (Claude Code, Codex, OpenCode). Why: the user runs several runtimes and does not want models fixed in the harness.

### D111 - 2026-10-02 - Project files and previews live on a separate content origin

2026-10-02, the user asked the agent to pick the best fix for the /preview risk and the /files relative-asset trade-off. The web app serves /files and /preview from a second port (a separate origin) with an unguessable token in the path instead of the login cookie. That origin cannot open /ws, and pages there load their relative images and CSS. This replaces the sandbox-only fix of B033 and closes audit S8.

### D113 - 2026-10-02 - No cloud runner to configure

2026-10-02: the user says the CloudFront cloud runner is likely destroyed. The --content-origin and --preview-origin setup for it is dropped, not pending. If a runner comes back, the setup is in factory-bridge/README.md.

### D126 - 2026-10-20 - A usage limit never stalls the work

2026-10-20 user decision: when an agent session hits its usage or session limit, Octa Harness knows which ticket that session holds, and another agent host or account the user has picks the work up where it stopped. The work must not wait for the limit to reset when another agent is free.

### D127 - 2026-10-20 - Board and terminal split collapses

2026-10-20 user decision: in the app, the board and terminal split collapses either way: collapse the board to give the terminal the full width, or the terminal to give the board the full width, and expand it again.

### D129 - 2026-10-20 - A freed ticket returns to its own session

2026-10-20 default for F053: when a limited session wakes and no other session took its freed ticket, next gives the ticket back to it. The no-take-back rule holds only after a takeover. This suits a user who runs one agent.

### D130 - 2026-10-23 - Artifacts sort and age filter

The artifacts panel gets a sort menu (newest, oldest, name A-Z and Z-A, size large and small) and age chips (today, 7 days, 30 days, older). Kind grouping goes away from the sort. The choice is remembered per project. The desktop app is not rebuilt until the user says go. Why: the user wants to find old artifacts and order them.

### D131 - 2026-10-24 - Pages open in the app browser, enforced

Each terminal and herdr pane the app starts gets an open wrapper first on PATH and BROWSER set to it. A URL or a local html, htm, svg or pdf file goes to .factory/state/browser.url and opens in the app browser. All else goes to /usr/bin/open. Why: agents ran open <url> and pages went to the default browser (Brave).

### D132 - 2026-10-24 - Artifacts read the whole project

The Artifacts panel walks the whole project from the root, also git-ignored folders. Outside .factory/artifacts it lists only files a person can view: pages, images, videos, PDF and Office files. It skips node_modules, .git, hidden folders and build output. Why: agents save deliverables in other folders (igrafx-trial videos/), and the panel missed them.

### D139 - 2026-11-07 - A UI gets a mock at once, before approval

2026-11-07: during grilling, the agent builds the local mock for each new visible interface at once, without asking, and asks its questions with the mock open. A mock is local and easy to undo, so it needs no approval. The user can say no mock. The clear part of a request starts at once; only the unclear part waits for an answer. Replaces the offer-a-mock rule. Source: the user, after the orlan-claude F196 mock waited for go.

Supersedes: D025

### D141 - 2026-11-08 - memory.md has an index, retire and an archive

Replaces D076 (H1 of the agent speed plan). The index has one dated line for each decision that is still true, capped at 120 lines, and each session reads the index alone. supersede retires a decision that a new one on the same topic replaces. retire removes a decision that is no longer true and that nothing replaces. Superseded and retired entries move to .factory/memory-archive.md with all their text, and memory show still finds them. Do not merge unrelated decisions to free a line. Project skills stay the agent's own, as in D076: the agent writes them without approval, and update never touches them.

Supersedes: D076

### D143 - 2026-11-08 - Heavy checks run on dev or staging first, else in the laptop queue

2026-11-08: the user decided where heavy checks run. When the project's dev or staging environment can run a check, run it there, and build nothing on the laptop. A deploy there still needs deploy: in .factory/config. Otherwise the check runs on the laptop, through ./factory verify run --heavy, so it waits its turn with the heavy checks of the other projects. The full e2e on the laptop starts its stack, runs and stops its stack in one heavy command, so the stack closes after. While a heavy check waits, the agent runs the light checks and continues other work. .factory/project.md names where each heavy check runs. Applies to every harness project from version 30.

Supersedes: D142

### D145 - 2026-11-11 - The new editor follows mock A (classic), with change tracking

On 2026-11-11 the user chose mock A (.factory/artifacts/design/editor-a-classic.html) as the direction for the new Files editor: the VS Code-like frame (activity bar, tree, tabs, breadcrumbs, minimap, split, status bar), and memory efficient. The user asked how changes are tracked, so the editor also gets a Changes view. Engine recommendation: CodeMirror 6, because it draws only the visible lines and is much smaller than Monaco. Mocks B and C stay as a record.

### D148 - 2026-11-12 - Subagents run on Opus 5.5, not on Fable 5.2

On 2026-11-12 the user said: 'can u spin opus 5.5 agents to do the work' and 'don't use fable 5.2 subagents'. Each subagent that the orchestrator starts in this project uses the model Opus 5.5. Why: Fable 5.2 agents hit the usage limits (a weekly limit on 2026-11-11 and a 5-hour limit on 2026-11-12) and stopped in the middle of the work.

### D149 - 2026-11-12 - Defaults of the stop hook in harness version 35

Agent defaults, to confirm. (1) Todo work behind running background jobs is pushed when the free todo tickets are more than the jobs: each job can hold one ticket. (2) A job that still runs at the end of the turn after its timeout push counts as checked and healthy, and is not pushed for its timeout again. (3) The system notification covers questions from factory ask only, not ticket waits, so tests with waits never notify. (4) A plain next lifts a pause only from the session that set it or from a shell with no session; goal continue lifts any pause. (5) A session with no known goal counts every free ticket as goal work while a question is open; --blocks-goal says the goal waits.

### D153 - 2026-11-12 - The Files editor saves on Cmd+S, not on blur

The old Files panel saved a text file when the text box lost focus. The mock A editor keeps unsaved edits per tab (dirty dot, its own gutter mark) and saves on Cmd+S or the Save menu item, as VS Code does by default. A tab with unsaved edits asks before it closes. Default taken by the M20 build on 2026-11-12.

### D154 - 2026-11-12 - The Files editor names the agent of an uncommitted edit from its transcript

Each uncommitted changed file goes to the agent session whose last successful Edit, Write, MultiEdit or NotebookEdit (Claude Code) or apply_patch (Codex) wrote it, read from the session transcripts of the open project, when the file did not change after that write. Its ticket is the last ticket that session moved to in-progress before the write, when the board still gives the ticket to that session. Other edits go to 'Not from a ticket'. Attribution is per file, not per hunk; an edit made through a shell command is not seen. Decided in M20 fix round 1 on 2026-11-12.

Supersedes: D152

### D155 - 2026-11-13 - The harness keeps a product small and close to the brief

On 2026-11-13 the user compared Forge (built with the harness, about 131,000 lines) with Madhoob Harness (built with plain Claude, about 39,000 lines, the same brief) and said: 'can u fix it and build the things, and then reinstall the new app with the editior ... make sure that we don't affect the herdr terminals cuz i have projects running'. The harness gets: (1) the brief as a file and a serves line on each ticket, with one list of the tickets outside the brief; (2) size as a number in the report; (3) a shrink goal on the existing milestone target with direction down; (4) a new decision lists the open tickets that name the same thing; (5) the plan step recommends the smallest shape; (6) a check for ticket ids in product text. All are changes to existing commands and skills: no new hook, no new skill, guidelines not gates. A stopped helper agent no longer stops the goal. The user gave the go to install the app with the mock A editor; the herdr server must survive. Why: every part of the harness added work and no part removed work or measured size. Defaults I took: the brief check is active only in a project that has .factory/brief.md; the size number is git line counts, with an optional size command in .factory/config; the text check reads README and docs by default.

### D156 - 2026-11-13 - The Changes view groups by ticket, by agent or by author

The Files editor Changes view has three groupings. By ticket: uncommitted files by the ticket of their writer, commits by the ticket id of the subject. By agent: uncommitted files by the agent session that wrote them; git records no agent for a commit, so this grouping lists no commits and says why. By author: commits by git author; uncommitted files by their writer, because git has no author for them yet. Default taken in the M20 editor fix round 2 on 2026-11-13, because the old 'By agent' grouped commits by git author.

### D157 - 2026-11-13 - The harness cleans up after itself each time

On 2026-11-13 the user said yes to the deletion of the old update backups and added: 'plz lets do it each time such that the codebase is clean'. So clean-up is a standing step, not a request: an update keeps only the newest backup, and old proof files and dead files get a regular check. The user also asked for a plan with: an audit of the code structure and dead files in the projects that agents built, the missing editor buttons (Problems panel, Run a command), and research on pstack / Poteto Mode by Lauren Tan for ideas that help the harness. Why: backups and proof files grew to 95 MB in one project with no rule that removes them.

### D158 - 2026-11-13 - Content that is not product leaves the product repo, and agents know the kinds of waste

On 2026-11-13, in the plan review, the user answered the question about the 31,000 lines of course transcripts in orlan-claude business/: 'yes we need to fix this, and we need the agents in the harness to be aware of these'. So: the folder moves out of the orlan-claude repo (a ticket in that project, the user approves the list before a deletion), and the harness tells each agent the kinds of waste found in the audit of 13 Nov (content that is not product, board ids in product text, hand copies, tool output, one-off scripts, very large files, template leftovers) and shows the waste count in the work loop. Why: agents wrote clean code but left waste around it, and no rule named it.

### D160 - 2026-11-13 - The editor runs the light checks of a project, one at a time, on a click

The Problems panel of the Files editor runs the bullets of the '## Checks' section of .factory/project.md whose label names tests, lint or type check, and not end-to-end, heavy, stack, slot or where. Each command in backticks is one command. When the section names none, it runs the typecheck, type-check, check-types and lint scripts of package.json with the package manager of the lockfile. A run starts only on the Run checks click, in the project folder, in the login shell of the user under nice -n 10, one run at a time for the whole app, with a Stop button and a 10 minute timeout. A file:line line with no level word (go vet, ruff) is a warning; error is an error; a note is not a problem. A line whose file is not a file of the project stays in Output only. Default taken by the editor3 session for F097 on 2026-11-13.

### D161 - 2026-11-13 - A file path on the Board, in Artifacts and in Source Control has an Open in the editor action

F098: the ticket sheet, each evidence row, the evidence viewer, the Artifacts header and the Source Control diff header have an 'Open in the editor' button. A click on an evidence path still opens the quick viewer over the ticket, as before (evidence-check proves it). Source Control opens the file at the line of its first change. Default taken by the editor3 session on 2026-11-13.

### D163 - 2026-11-13 - The stop hook names a wait to the user; the agent does not repeat it

When the turn stops on a running job or a wait, the stop hook shows the user one line: Waiting on <what>. The agent does not repeat that status in its reply. The hook can show the line again on a later stop of the same kind; it wakes no agent. Changed by F047 on 2026-10-01.

Supersedes: D008

### D164 - 2026-11-13 - The stop hook pushes open work of its own; a running job is a wait

The stop hook pushes a session that has its own open work, in-progress included, and no running background job. A running job or a running subagent is a wait, not a push. The defaults of version 35 are in D149. Changed by B030 on 2026-10-01.

Supersedes: D017

### D165 - 2026-11-13 - A verifier writes its findings as it goes; the parent collects them

The parent never sits idle on a verifier. It keeps working and reads the report when it comes. The verifier writes its findings to .factory/artifacts/verify-<id>.md as it goes, so a partial result is kept. Before a boundary is done, the parent collects the result: one message to a quiet verifier, then one respawn, then it verifies itself. Blind verification runs at a boundary, not for each ticket (D048).

Supersedes: D009

### D166 - 2026-11-13 - The user's own Orbit checkout is never touched

No harness file, clone or factory session touches ~/Documents/Projects/orbit, the user's own checkout. The bridge polls Orbit and drives harness projects in their own folders. The bridge token lives in ~/.factory-bridge/env and is placed unread. The old part that said no factory session touches Orbit at all was reversed for the runner clone (D083).

Supersedes: D056

### D167 - 2026-11-13 - M7 answers from the plan review

Icon: octopus 1, the builder with tools (F036). The artifacts page keeps the grid and adds the list-with-viewer layout behind a toggle (F033). No password manager in the app browser: the user said 'dw about it'. The app shows .factory/credentials.md to the user beside the Try it yourself strip. OnlyOffice is too heavy for the resource rule; mammoth stays for docx. The old sentence that the agent never reads credentials.md is replaced by D107.

Supersedes: D075

### D168 - 2026-11-13 - Do not claim prompt changes provide runtime enforcement

A markdown rule does not enforce a runtime action, and an agent does not say that it does. For a host fix, verify the real wait and continuation capability of the installed host. Prove child completion, wait timeout, a real credential blocker and the user stop. Keep the user stop and the permission limits. If a runner adapter is necessary, name it and its deployment scope before external state changes.

Supersedes: D006

### D169 - 2026-11-13 - Nothing is installed globally

create and init copy the CLI into the project with a ./factory shim, so a project is self-contained and works anywhere node runs. factory update brings a new harness version into a project. Two known exceptions write outside a project: the heavy-check lock files under /tmp, and scripts/codex-lavish-global.mjs, the personal Codex wiring that the user asked for (D088).

Supersedes: D015

### D170 - 2026-11-13 - Never quit, restart or reinstall the Harness app without the user's go

The user works in the open Harness app. An agent does not quit, restart or reinstall it until the user says go for that build. A new build waits in madhoobing-harness-ui/dist/ until then. The first case was the M14 build on 2026-10-03; the go of 2026-11-04 is in D138.

Supersedes: D114

### D172 - 2026-11-13 - The harness stands alone; the app is optional and depends on it

A person can clone a harness project and use its files, CLI and agent workflow with only node and a terminal, without the app. The CLI, AGENTS.md, the skills and the hooks are the whole product. madhoobing-harness-ui is an optional viewer and driver: it reads .factory/ and runs the project's own ./factory, and it does not own required state or behavior. The dependency runs one way: the UI adapts to the harness. A review tool must support the full review loop without the app. Merges D001 and D020.

Supersedes: D001

### D173 - 2026-11-13 - One engine, one adapter per host

The stop decision lives in .factory/hooks/engine.mjs and names no host. Each host has a thin adapter that reads its payload and writes its output shape: claude.mjs, codex.mjs, cursor.mjs and the OpenCode plugin keep-going.js. A fix to the decision is made once in the engine, and each host gets it. Merges D040 and D068.

Supersedes: D068

### D174 - 2026-11-13 - Optional project panels start closed

Source Control and the Try it yourself and credentials box start closed each time a project opens, also when they were open before. The user opens them with their toggles. Source Control stays a panel between the board and the terminal, with changes, diffs, staging, commits and outgoing commits. Merges D084 and D085.

Supersedes: D084

### D175 - 2026-11-13 - The marketing template is general and reuses the shared harness

The marketing template keeps the shared factory memory, tickets, grilling and verification. It has no company setup: grilling guides each user to set the company, goals, channels, tools and rules. It covers all marketing work, not only images or content. It reuses the existing marketing skills; batelco2 is a reference for production methods only. Lavish is not a requirement. Merges D095 and D096.

Supersedes: D095

### D176 - 2026-11-13 - The board filters by one or more milestones

The board filters tickets by one or more selected milestones, and shows the description of each selected milestone. Old projects stay compatible. Named scopes and session filters are outside this feature. Merges D102 and D103.

Supersedes: D103

### D177 - 2026-11-13 - Each skill owns the agreement text it needs

Skills are optional per project. The agreement lists the installed skills inside the factory:skills region, and the CLI rewrites only that region. Text outside the markers is the project's own. Moved on 2026-11-13 from the old app board in madhoobing-harness-ui/.factory (its D001, 2026-08-12).

### D178 - 2026-11-13 - Review gates are a per-project switch

The stop-and-ask review gates live in the optional review-gates skill, not in fixed agreement text. factory skills disable review-gates removes them. Moved on 2026-11-13 from the old app board in madhoobing-harness-ui/.factory (its D013, 2026-08-17).

### D179 - 2026-11-13 - A scaffolded file names no skill that the project did not choose

Files that a new project gets (credentials.md, memory.md, the AGENTS.md body) carry no words that belong to an optional skill. A skill's own words live in the skill and its region section. A test checks each file of a new project for this. Moved on 2026-11-13 from the old app board in madhoobing-harness-ui/.factory (its D015, 2026-08-19).

### D180 - 2026-11-13 - The default skills of a new project are an app preference

Which optional skills a new project starts with is a preference of the app in userData/preferences.json, never harness state. The harness must work with no window open. Moved on 2026-11-13 from the old app board in madhoobing-harness-ui/.factory (its D006, 2026-08-12).

### D181 - 2026-11-13 - App: tickets in review are approved on the board, not in Artifacts

Artifacts holds artifacts only; tickets in review do not show there. The In review cards of the board carry Approve, and the dashboard Needs you box is the view across projects. Moved on 2026-11-13 from the old app board in madhoobing-harness-ui/.factory (its D003, 2026-08-12, and D008, 2026-08-15).

### D182 - 2026-11-13 - App: the Needs you box scrolls inside a capped height

The dashboard Needs you box scrolls inside a capped height, so the review queue does not push Review sessions and Projects off the screen. Moved on 2026-11-13 from the old app board in madhoobing-harness-ui/.factory (its D007, 2026-08-15).

### D183 - 2026-11-13 - App: a markdown file opens in preview, one pane at a time

A markdown file opens in preview. Preview and Edit show one at a time, not side by side. Moved on 2026-11-13 from the old app board in madhoobing-harness-ui/.factory (its D004, 2026-08-12).

### D184 - 2026-11-13 - App: the mouse wheel in the dock goes to the terminal program

Mouse-wheel input in the dock goes to the focused terminal program, so Claude Code can show earlier messages. The xterm scrollback stays off, so a TUI does not show old redraw frames. Moved on 2026-11-13 from the old app board in madhoobing-harness-ui/.factory (its D009, 2026-08-15).

### D185 - 2026-11-13 - App: an older project harness asks at the door

When a project's harness is older than the app's, opening the project asks first: update now, see what the update writes, or not now. Not now is kept for that version. The dock waits for the answer, so an update lands before the session starts. Moved on 2026-11-13 from the old app board in madhoobing-harness-ui/.factory (its D017, 2026-08-19; not now per version replaced once per app run).

### D186 - 2026-11-13 - Host wiring only for the hosts that a project uses

Built in version 45 (C038, plan D159). create, init and update wire Claude Code always. They wire Codex, Cursor and OpenCode only when the command of that host is on the PATH, or the project already has files of that host that the harness did not write. --hosts sets the list by hand. .factory/config records it as 'hosts: claude, codex', so an update on another machine does not flip it. update removes the wiring of a host that is not chosen only when each of its files is the harness copy. A changed file keeps the whole host and is named. A hook file that a version retires is still removed by update when it matches a shipped version. Why: each project carried .cursor/ and .opencode/ wiring that it did not use.

Supersedes: D171

### D187 - 2026-11-13 - Defaults of B070 round 2: ticket show status, the order of next, edited harness skills

Defaults taken on 2026-11-13 for harness version 47, each reversible and each keeps the behavior of the 9 live projects. (1) ticket show --json keeps status as the folder of the ticket (the app reads it); the help now says so. (2) next keeps the order status rank, then the id as text, so B and C tickets come before F tickets; the help, the code comment and harness-cli now say so. (3) update keeps a harness skill folder that holds a file no harness version shipped, and names each such file, in place of a rewrite of the folder; no live project had such a file.

### D189 - 2026-11-13 - App: a pinch in the browser panel magnifies, it does not change the zoom level

A trackpad pinch over a page in the browser panel magnifies the spot under the fingers, as in a browser, and the percent stays. The buttons, Cmd + and -, and Cmd or Ctrl with the wheel still change the zoom level in steps. The user asked for this on 2026-11-13. The Artifacts view still zooms in steps on a pinch.

### D190 - 2026-11-13 - The harness tells the user when a feature is ready to try

A move to done names each feature of the map in verify.md whose tickets are all done, and tells the agent to say it at once: where it is and how to try it. .factory/state/ready.json keeps the list, status shows the 5 newest, and the app shows them as green rows in Needs you. Why: the user had to ask a Forge agent if anything was ready to test (2026-11-13). The harness stands alone: the CLI owns the list, the app only shows it.

### D192 - 2026-11-15 - Leaving counts as the handoff, and each independent ticket gets its own agent

The user typed 'do not wait, you decide' 12 times and 'use subagents' 5 times in 10 days (study of 2026-11-15, 540 messages). The agreement now says that 'decide yourself' or 'I go to sleep' holds for the rest of the session, and tells the agent to give each independent ticket its own agent. The agreement got shorter (17,491 to 17,441 bytes).

### D193 - 2026-11-16 - A question with a default holds no work

Decision of 2026-11-16, from the Forge stop: a wait or question with a default never stops a session and is not counted as 'need you'. The desk shows it under On default, and desk ok takes all defaults. A --blocks-goal hold ends at goal continue or when the session finishes a ticket. The same open question is recorded one time.

### D194 - 2026-11-17 - No desk: the report says what was finished

The user said on 2026-11-17: remove the desk. The folder, the command and the status line count are gone in version 54. The user wants each report to start with what was lately finished, in words that show what is implemented: report lists the tickets that reached done since the last report, and the reply starts with Done: and one line for each. Still true from before: no sounds, no notifications, no badge.

Supersedes: D191

### D195 - 2026-11-18 - No code in a Bash heredoc

The user asked on 2026-11-18 for a rule in the agreement: never put code in a Bash heredoc, write the script to a file and run it. Why: Claude Code asks the user for a heredoc with backticks or a dollar expression, even in bypass mode. To stay under 17,500 bytes, version 55 cut two sentences: the 200 lines to 50 lines sentence and the fix built on a guess sentence.

### D196 - 2026-11-20 - Audit overhaul: 5-phase harness, Changes feed, Lean Tasks, Harness Plannotator

User approved the full 5-phase overhaul on 2026-11-20: (1) fix compaction cap, tunnel stop-hook bug, cloud-guard/block-rm-var false blocks, CLAUDE.md/profile drift, codex double scan, red UI checks, watch.ts polling; (2) auto What Changed feed (.factory/changes.md + JSON + Stop hook + UI) and Lean Tasks (start/done compound flow, 3-lane default, conflict-free memory, auto-cleanup); (3) shrink AGENTS.md <= 8 KB and 16->4 core skills; (4) built-in Harness Plannotator (Lavish cards + Mermaid + architecture diagrams + inline comments, native app + standalone server) and per-project Browser fix; (5) split factory.mjs monolith and build-time bundle. Defaults taken: start Phase 1 first, keep per-project embedded browser alongside top-bar default-browser switch.

### D197 - 2026-11-22 - Remote checks enforcement: checks: remote in .factory/config

User requested 2026-11-22 after Agentic-lab ran pre-push local tests/Docker on the laptop: add harness-level checks: remote (+ optional remote-check: <cmd>) in .factory/config. cloud-guard.mjs blocks local test/lint/typecheck/build/docker-up commands and local-test git pushes, verify run enforces --remote or runs remote-check, and pre-push skips local laptop gates when checks: remote is set.

### D198 - 2026-11-25 - Intentional hard gates and guidelines

The harness uses guidelines by default and enforces hard gates only where prose failed or leaks cannot be undone: cloud-guard.mjs (pkill/pattern kill, heredocs with backticks/$(/${, checks: remote, direct plannotator annotate, post-handoff guard: lines, and cloud-mode destructive commands), .githooks/pre-commit (blocks .factory/credentials.md), and goal done (blocks while goal work remains). PreToolUse guards run on Claude Code only today; other hosts get stop decisions and agreement guidelines (D168). Replaces D134 and D162.

Supersedes: D162

### D199 - 2026-11-25 - Board routing stays source-blind; explicit audit commands inspect on demand

Board routing (./factory next) never hardcodes project judgement or inspects source code; the agent judges. Explicit inspection commands (./factory scout, ./factory size --waste, ./factory verify ids) scan tracked files deterministically when called. Narrows D012 after v59 scout.

Supersedes: D012

### D200 - 2026-11-27 - Plan review uses forked AliProgrammin/plannotator as plannotator/ submodule

User chose to fork backnotprop/plannotator into AliProgrammin/plannotator (mounted as git submodule plannotator/ inside Madhoobing-harness) and use it as the primary ./factory review engine instead of maintaining a custom viewer from scratch. The fork adds clickable Q1 decision cards with Something else write-in, Clean default theme with no first-run dialog, no 30s tab-switch dismiss, and auto-close tab on submit; the built-in viewer remains as fallback when plannotator is not installed.

### D201 - 2026-11-27 - Harness v66 vendors verbatim upstream skills and integrates Plannotator in Harness UI

Retire custom grill, design-mock, and plan-review skills in favor of 1-line AGENTS.md instructions backed by verbatim pinned upstream skills: mattpocock/skills grilling + grill-me (6f7f7831, MIT), phuryn/pm-skills 10-skill Product Design pack (9af7bfd0, MIT), and pbakaus/impeccable (2fc5e145, Apache-2.0), tracked in .factory/vendor-skills.json. Move architecture-diagrams to .factory/tools/architecture-diagrams/. Add mandatory Product Design step after grilling. Integrate plannotator annotate and plannotator review directly into Harness UI (Files tree, Editor header/menus, Changes view, Source Control, Artifacts, Workspace top bar) following the top-bar browser switch.

### D202 - 2026-11-28 - factory review prints an Opened line when the Harness app takes the hand-off

Cause of two review tabs: the Harness app opens the address from .factory/state/browser.url, and then the agent opens the printed address again. Since version 67 the command watches the hand-off file for 5 seconds. When a viewer deletes it, the command prints: Opened: the Harness app shows this page. Do not open it again. With no viewer it prints nothing more. The agreement has no rule for this: its template is 11 bytes below the 8000 byte limit.

### D203 - 2026-11-28 - Harness UI redesign direction: agent in the center, modern dark IDE with a large pixel game layer

The owner rejected 3 mocks on 2026-11-28 (terminal, bitmap desktop, operator console): too much costume, not modern, layout not new, too dense. Interview result: agent terminal fills the center; other features are side sheets on demand; left rail is projects then their agents; needs-you is a card over the terminal plus a queue for other projects; the game layer has pixel agents with states, quests with progress bars, day scores and streaks, and a pixel world view. Full text: madhoobing-harness-ui/PRODUCT.md. Rejected mocks: .factory/artifacts/design/harness-redesign/option-a, -b, -c.

### D204 - 2026-11-30 - Grilling rounds go in a plan, and grill-me is removed

Release 69: the agreement tells the agent to ask each grilling round as :::question blocks through ./factory review. The vendored grilling skill stays unchanged. review also warns on the chat form of a question. The user chose to remove grill-me on 2026-11-30: it was only a second name for grilling. update removes an unchanged copy in each project.

### D205 - 2026-11-30 - Harness UI redesign is on hold: the current design stays

On 2026-11-30 the user chose to keep the current app design for now. Do not build variant D or E. The mocks stay in .factory/artifacts/design/harness-redesign/ and the interview result stays in madhoobing-harness-ui/PRODUCT.md, for a later restart. D203 is the direction if the work starts again.

### D206 - 2026-11-30 - The harness owns the grilling skill: a round is a plan

Release 70, on the user's word of 2026-11-30: grilling is no longer an unchanged copy of mattpocock/skills. Its round format is a plan file of :::question blocks that the agent opens with ./factory review. Cause: a one-line rule in the agreement lost against the chat format in the skill text (release 69). This changes D201 for this one skill. A real agent session in a throwaway project wrote 10 blocks and opened the review. A new upstream version does not come in by itself.

### D207 - 2026-12-01 - Harness v71: grilling has few rounds and a clear end, status has no hour estimate

From the agentic-infra session of 2026-11-30 (7 rounds, 51 questions). The grilling skill sets 2 rounds as the target, each round says 'Round n of about m', a user limit on rounds is obeyed, the last round asks 'Build now or plan only', and plans use the board milestone names. A wrong CLI call prints the syntax of the command. factory status has no hour estimate: it measured clock time. The app Review tab shows 'Answered' for a question round and counts from the stored answers. The user approved all 7 items on 2026-12-01.

### D208 - 2026-12-01 - Harness v72: a scope answer sets the order, not a stop

From agentic-infra on 2026-12-01: the agent finished 'AI gateway, then the rest of step 1', goal done was refused for open step 2 tickets, and it asked 'Start step 2 now?' and waited 1 h 42 min. Now the grilling end question has 'Build and continue' (recommended), 'Build, then stop' and 'Plan only'. The agent continues with the next board work and does not ask. goal done takes --limit with the user's own words to close a goal with open work, and records the words in progress.md. The user said go on 2026-12-01.

### D209 - 2026-12-02 - Attention and memory plan: 5 changes approved for the board, plan only

User answers of 2026-12-02 (plan round 2). Build all 5: Waiting-on-you home with notifications, answer on the card, memory rules and limits, session review at goal end, attention numbers. A notification opens the session that asked and gives the context of the work. The user's attention is scarce: this holds for the full harness and the app. Dashboard: 3 mocks first (this lifts the redesign hold for the dashboard only). Away from the Mac: the agent takes its default after 30 minutes for choices it can undo, shown in a decided-without-you list. Grilling stays, with few rounds; the agent then works as long as it can toward the goal. The session review also shows UI changes, features and solution changes, with code detail on demand. Run it on the 4 projects above the memory target. Plan and tickets only: no build until the user says so.

### D210 - 2026-12-02 - The plan review page is Interrogator, in a private repository, and it is the one place to review

User, 2026-12-02. The tool Plannotator is named Interrogator for the user: page title, app labels, harness text (version 73). Our copy is the private repository AliProgrammin/interrogator (main and 239 tags; not a GitHub fork). The public fork AliProgrammin/plannotator stays until the user deletes it. One plan holds all that the user reviews: questions, research, diagrams, and mocks too. No separate HTML page for a plan or a report. The grilling end question has 'Finalize the plan': one last page with the features and the scope of the goal. More feedback: no dock badge; the agent needs the user only when it truly needs the user; a single question uses the answer card of the review page, for each agent host.

### D211 - 2026-12-02 - Go for the attention and memory goal: build all 11 steps and continue, rename inside the code, push allowed

User, 2026-12-02, final plan page: 'Build and continue' for the 11 steps of milestone M24 with no questions between them, except the mock selection and the memory proposals of the 4 projects. The name Interrogator goes inside the code of the review tool too. 'you can push': the harness repository may be pushed to GitHub (done on 2026-12-02, 491 commits).

### D213 - 2026-12-02 - Lint against slop: install the 2 ready skills as they are, plus one small skill of our own

User, 2026-12-02: 'yes i agree'. The harness ships install-anti-slop (dmmulroy/anti-slop, MIT) and migrate-oxlint-config (cloudflare/oxlint-config, Apache 2.0) with no change, fixed to a commit, and a new skill lint-practices that says when to use them: a project keeps its own lint tool; a baseline so that old code is not a failure; lint on changed files before done; the style rule off; 2 times makes a rule or a test. No CLI change. The pilot is the harness repository. A done warning comes only if agents skip the lint.

### D215 - 2026-12-02 - User went to sleep on 2026-12-02: decide yourself for the rest of this session

The user asked 'can i go to sleep' on 2026-12-02 in the evening. This is the handoff: do not stop to ask. Take a default for each choice that can be undone and record it. Do not do these without the user: delete the public fork AliProgrammin/plannotator, apply memory merges or retirements in the 4 large projects, change the user's global rules file, or any step that deletes data, spends money or touches production.

### D216 - 2026-12-02 - The review tool runs from a stable copy, never from its working folder

Type: rule

The installed command ~/.local/bin/plannotator starts /Users/alihussain/.local/share/interrogator-stable (a git worktree of the review tool at a tested commit, with its own packages and built pages). It is not in ~/.interrogator: that is the data folder of the tool. To update the tool: commit in the working folder plannotator/, check out that commit in the stable copy, run bun install, build:review and build:hook there, then start it on one plan and take a screenshot before any use. A build in the working folder is no proof: on 2026-12-02 an old package link hid 2 wrong imports there, and only the fresh copy showed the fault. Version 3f14aec (the name Interrogator inside the code) is live in the stable copy.

Supersedes: D212

### D217 - 2026-12-03 - The projects column is reversed: the dashboard and the old workspace layout are back

On 2026-12-03 the user did not like the projects column and said to reverse the UI and keep the other features. Commit 5235614 reverts 3423e20, f7faabb and d54b40c. The notification (F116), harness versions 73 to 78 and Interrogator stay. The 2 lines of the app in the herdr config are removed. Do not bring the column back without a new mock that the user approves.

Supersedes: D214

### D218 - 2026-12-04 - Questions go to one page for each project in Interrogator, and only for 7 reasons

User answers of 2026-12-04 on the plan questions-in-interrogator.md. An agent can ask only for: money, access, no undo, other people, product direction, the look, a stated limit or rule. All other doubts: decide, record, continue. The agent checks with its tools first and asks all questions in one batch, so that it works as long as possible with no interruption. One banner comes when the agent has no more work that needs no answer. The dashboard shows a count on each project card in place of the Needs you list. The 140 old waits go through the gate. A card with a default takes the default after 3 days. Go: build and continue. My assumption: the default of a card is the safe path, it spends no money and deletes nothing.

### D219 - 2026-12-04 - The 140 old waits went through the gate on 2026-12-04: 64 cards, 76 closed

The list is .factory/artifacts/C048/old-waits.md, with the command to open a closed question again. In orlan-claude, the tickets whose duplicate wait was closed are blocked by the ticket of their card (C029, F127, F170, B071), and the Finance tickets C013 and F069 to F072 belong to the user (their D067). From harness version 81, a ticket whose card took its default after 3 days goes to the user, so next gives it to no agent. The review tool has GitHub Actions turned off in the private repository AliProgrammin/interrogator.

### D220 - 2026-12-04 - The lint pilot ends with its default: the lint stays in the harness repository only, with no rule changed

The old question on the lint rule set was closed on 2026-12-04 as a choice that the agent can decide. The pilot record is .factory/artifacts/F125/lint-baseline.md: 0.4 seconds for a ticket, and most of the 115 findings are style for this code base. The lint skills stay in all projects. A project turns the lint on when its own agent or the user wants it.

### D221 - 2026-12-04 - Fewer questions: cards get Yes, No and Not yet, and the usual answers are known before the build

The user approved the plan fewer-questions.md on 2026-12-04. A May I card has Yes, No and Not yet. No cancels a ticket with no work, Not yet parks it. Permissions are set for each project in grilling, with read-only steps free as the start. The live steps of a goal are one list in the plan. A feature with no outside account is asked for each feature in the plan. The people list is one list in each project, not one for the Mac. Cards with one blocker are one card. Plan questions and build cards go on one page with one chip. The 14 Agentic-lab defaults open again. The 45 open cards go through the new rules, with context for each project. A question outside the 7 reasons uses --needs other with a reason, and the session review counts such cards. Next step: build and continue.

### D222 - 2026-12-04 - The harness-dream skill: the user starts it, readers use the Sonnet model, and it only proposes

The user asked on 2026-12-04 for a skill that the user starts by hand. It collects the session digests of each harness project since the last run with no model (.claude/skills/harness-dream/collect.mjs), starts one reader agent for each project on the Sonnet model, groups the observations, and shows at most 5 proposals on one plan page in Interrogator. Nothing changes before the user approves. The skill file does not name the model, because no skill names a model (D109). This entry names it.

### D223 - 2026-12-04 - A card reference travels with the answer, and an open question page does not change

Two independent checks on 2026-12-04 found that matching an answer to a card by its place on the page fails when the page is written again. From harness version 88 each card headline starts with a short reference, for example [k7f3], and an answer applies only to the open card with that reference. An open page is a session file that no other command writes. Typed text never approves a spend, a step with no undo or a limit: only the Yes button does. A typed no or not yet counts.

### D224 - 2026-12-04 - Dream run 1 approved: clear tickets, proof on request, where are we, a small milestone check, a known-scope mode

The user approved the plan dream-2026-12-04.md on 2026-12-04. Build: a ticket with for whom and why and how to try it, a screenshot or a video on request (the agent asks if it is for one feature or the full goal, and recommends one), 3 first lines in each status and report, the milestone check in its smaller form (the full suite and the lines of the brief), and a mode for a known scope, then a second run of the bake-off brief. From the user's notes: a Later list before To do with a check that old work is still wanted, a session that stopped by an error shows in the app with a Continue button, and an expired login shows before the user leaves. Focus: speed and quality, and the user's attention is scarce. Next step: build and continue.

### D225 - 2026-12-04 - Start a review page as a tracked background job, so the session wakes when the user sends it

Type: correction

On 2026-12-04 the user had to type 'i finished the plan' 3 times. The cause: the agent started ./factory review in a detached subshell, so the host did not wake the session when the command ended. Start ./factory review and ./factory questions --open with the background option of the host (run_in_background in Claude Code) and a timeout, never with a detached subshell. Then the end of the command wakes the session, and the agent reads the answers with no word from the user.

### D226 - 2026-12-05 - Dream run 2 approved: the review pile, one card for an expired login, a limit of 3 milestones, a memory with 2 shelves

The user approved dream-2026-12-05.md on 2026-12-05, from a deep run on docker-manged-agent. Build: a ticket in review that an agent can prove is work and holds a stop (a guard change, with an independent check before the release); one card for each expired login with the check at the start and before a stop, in the smaller form with no banner at once; at most 3 milestones in work and a line of the brief on each new ticket; a memory archive with a move that needs no approval for records and run results, and a search by fit. The user asked how existing projects get it: memory archive --auto runs in each project at the roll-out, with a list to undo. Also 5 actions on the board and the rules of docker-manged-agent. Next step: build and continue.

### D227 - 2026-12-05 - Design after 3 checks: a ticket in review has 2 states, a login is checked only on request, the memory sort moves exact copies only

On 2026-12-05 three independent checks found defects in releases 92 to 94. Two designs failed 2 fix rounds and were replaced. A ticket in review is free work for an agent or is handed to the owner with a reason. An agent that cannot prove it uses a way that the owner sees: a login wait, a question, a blocker, or Later. No private hold. A login check runs only in access check, in status, and on the card answer, never inside next or the stop hook, because a check inside next locked the board. memory archive --auto moves only an entry whose text is equal to another entry, and lists other candidates for an agent to read. Rules by words or types moved live decisions.

### D228 - 2026-12-05 - Harness optimization plan approved (2026-12-05)

User approved 5 of 6 proposals from .factory/plans/harness-optimization-2026-12-05.md: merge 3 Stop hooks + trim default skills from 29 to ~14; add 1-page Architecture block + release-readiness check (gated to new projects and high-risk/production work); add 3 release guardrails + refactor CLI modules by domain; wire shared command guards and compaction recovery to OpenCode and Codex; run 4-task paired benchmark. User rejected Proposal 1 (fast/standard/strict workflow profiles).

### D229 - 2026-12-08 - Question cards carry real context, real choices and a recommendation; risky cards never answer themselves

User asked on 2026-12-08 for cards with context, a real question, real answers and a recommendation, not only yes or no. Harness v97: the card headline is the question (35 words at most); --context needs 12 words or more; --recommend "<label> - <why>" is required; options are the usual form, --yes only for one action. After 3 days only a safe choice default is taken. Yes-no, money, no-undo and limit cards stay open until the user answers. The 7 questions that closed by themselves on 2026-12-07 were asked again in this form.

### D230 - 2026-12-08 - A new screen starts as gray wireframes in rounds

A new app or screen starts as gray wireframes in rounds: lock the frame, then one decision per round, then the full high-fidelity look only after the frame is locked. Mock makers get the user's pain points, the locked wireframes and a reference app, not a long feature spec. Evidence: the Orlan Mac app session of 2026-12-08 - 54 minutes of three full mocks were rejected as too much and too alike; 4 wireframe rounds locked the app in about 18 minutes. The skill is wireframe-rounds.

# Try it yourself

- 2026-09-05: Factory evidence browser - open the cloud Harness Browser tab at `http://localhost:3113/vnc.html?autoconnect=true&resize=scale&path=preview/3113/websockify`. Sign in as `factory@orbit.app`. The persistent browser runs on the existing EC2 runner.
- madhoobdev runner checkout: /home/ubuntu/projects/madhoobdev. Cloud Harness: https://d2s1isbdxjbrjf.cloudfront.net, factory-todo project, madhoobdev session tab. Preview: enter http://localhost:3112 in its Browser tab. Preview process: tmux madhoobdev-preview. AIPick codebase name: madhoobdev. Setup evidence: .factory/artifacts/C004-madhoobdev-setup.md.
- Harness app on the VM: https://d2s1isbdxjbrjf.cloudfront.net (CloudFront E38BIJ1XBAZWYW, runner port 8080, service harness-ui). First visit sets the password with the token in `~/.harness-ui/setup-token` on the runner. Projects live in `/home/ubuntu/projects`.
- Add a codebase to the factory: on the runner, `factory-codebase add <name> <repo-url> "<describe>"` (`/usr/local/bin/factory-codebase`, source `factory-bridge/factory-codebase`), then paste the printed key into GitHub as deploy key `factory-runner`. `factory-codebase remove <name>` takes it out. Clones live in `/home/ubuntu/projects/<name>`, keys in `~/.ssh/factory-<name>`, sessions in tmux `<name>`, tabs "<name> session" in the Harness app, entries in `~/.factory-bridge/config.json`.
- The bridge's Orbit token lives in the SSM parameter `/factory/orbit-env`, read at start by
  `/usr/local/bin/factory-bridge-run` and held in that process alone. Nothing is on the runner's
  disk. Its Orbit user is `Admin` today, which is a known defect: see M000 parked findings.
- `/home/ubuntu/factory-bridge` on the runner is a symlink to
  `/home/ubuntu/projects/madhoobing-harness/factory-bridge`. A bridge change deploys by writing
  there and restarting `factory-bridge`.
- Orbit project keys are 6 characters at most. `FQA` is the scratch project for factory proofs, so a
  test never touches the AIPICK inbox.
- Runner terminal: run `./factory-bridge/runner-terminal.sh` after `aws login`; it opens http://localhost:7682 with the runner's sessions. Sign in to Claude Code there with `/login` once.

- The factory runner: EC2 `i-0818afbc262c8dc99`, `factory-runner`, t3.xlarge, us-east-1, no inbound
  port. Reach it with `aws ssm start-session --target i-0818afbc262c8dc99`, then `sudo -iu ubuntu`.
  Credentials go in `/etc/factory/` (see its README there); the agent never reads them. Sessions:
  `factory-session <name> <checkout>`; the browser view is `factory-ttyd.service` on localhost:7681, reached by an SSM port forward on
  7681 from your Mac. No Tailscale.
- 2026-09-03: Orbit's production runs on ARM Fargate. Its image must be built for linux/arm64: on
  an Apple Silicon Mac natively (no --platform emulation, which crashes at the end of next build).
  In zsh write `${REPO}:latest` with braces: `$REPO:latest` applies the `:l` lowercase modifier
  and yields `orbit-prodatest`. That, not a carriage return, mangled two deploy runs today,
  or on an ARM machine. The x86 runner cannot build it natively; a future Orbit deploy from the
  runner needs a Graviton instance or an emulated build.
- 2026-09-03 night: the user sleeps; nothing waits on them. End-to-end proof of phase 1 is a todo
  list app built through Orbit: an Orbit project, a repository, a harness session on the runner,
  a ticket filed in Orbit, the bridge carrying it, evidence back on the ticket. Where the session
  needs a Claude login, use OpenCode with a free model on the runner instead, so no limit and no
  login blocks the proof. Questions go through ticket wait. Report everything in the morning.
- 2026-09-03 21:40: the bridge runs on the Mac tonight in tmux session `bridge`, config
  `~/.factory-bridge/config.json`, log `~/.factory-bridge/bridge.log`; the todo project's session
  is `todo` (OpenCode, model opencode/big-pickle, free), browser view `ttyd` on localhost:7681.
  The same config moves to the runner in the morning after `aws login`.
- 2026-09-03 22:00: `AliProgrammin/factory-todo` already existed with a full todo app (Express,
  Prisma, Turso, React, Vite). The proof builds alongside it under `plain/` on port 3300 and touches
  nothing else. OpenCode asked its first question with an on-screen picker, not `ticket wait`; the
  bridge's ten-minute silence rule caught it and opened the admin inbox issue TODO-2.
- 2026-09-03 22:25: unattended proof passed. TODO-3 filed in Orbit at 22:12, picked up in 3 s,
  one harness ticket F005, built, tests 10 green, pushed, evidence linked, `factory report` run,
  Orbit in review at 22:21: nine minutes, no human. The bridge and OpenCode on a free model.
- 2026-09-03 23:15: ORBIT-1 verified sound: 207 integration tests green alone. Two Orbit
  integration runs at once on the shared test database fail each other (30 failures); run them
  one at a time, or give each run its own database. The next gap for the loop is ORBIT-3, single
  label add and remove; ORBIT-2 is the bridge's admin inbox issue.
- 2026-09-03 23:55: the builder learns from review comments on the Orbit ticket: after two notes
  about harness files in feature commits and evidence naming, ORBIT-4 came back as one clean
  commit with evidence named by the harness id. Review comments on the Orbit ticket are the
  feedback loop for a session that reads the ticket thread.
- 2026-09-04 00:35: OpenCode's free Zen quota ran out on ORBIT-6 ("Free usage exceeded"). The
  Orbit session now runs Claude Code on this Mac's personal login, in tmux session `orbit`, cloud
  mode, so the keep-going, cloud-guard and cloud-question hooks all fire. The board carried the
  state across the switch: three tickets open, one in progress.
- 2026-09-04 00:50: the same gap shape took the free OpenCode model 25 to 30 minutes and Claude
  Code 8 minutes, with the harness hooks live. Claude Code's Stop hook committed the board on the
  feature branch locally; the pushed branch stayed feature-only.
- 2026-09-04 02:30, the night's end. All ten Orbit gaps built by the factory through its own
  loop, each verified alone against every Orbit gate, pushed, in review in Orbit. Two product
  questions raised by the sessions through `ticket wait` reached the right people as Orbit
  comments: webhook targets (admin, ORBIT-7) and project-token page access (requester, ORBIT-8).
  The bridge, the `orbit` Claude Code session and `ttyd` on localhost:7681 keep running on the
  Mac. Waiting on the user: promote the branches, `aws login`, then the runner.
- 2026-09-04: the Orbit factory loop runs from its own clone at `~/Documents/Projects/factory/orbit` (cloud mode, test database `orbit_test_factory`, harness files excluded from git). `~/Documents/Projects/orbit` holds no harness file any more. Sessions on the Mac: tmux `orbit` (Claude Code, personal login), `bridge`, `ttyd` on `localhost:7681`.
- 2026-09-04: the factory loop now runs on the EC2 runner alone: `factory-bridge.service` (TODO project, token read from SSM at start, nothing on disk), `factory-ttyd.service` on the runner's localhost 7681 attached to tmux `todo`, the todo clone at `/home/ubuntu/projects/factory-todo`. The Orbit clone and the Orbit deploy key were removed from the runner and from GitHub. The Mac runs no bridge and no factory session.
- 2026-09-05: Orbit's API changed under the bridge: statuses are named per project (`status: "In Review"`, `statusCategory: "IN_PROGRESS"`) and `issue.update` takes the name. The old codes (`IN_REVIEW`) fail with a 422. The bridge reads the category for done, matches "review" by name, and reads the review name from `project.get`. A delivery Orbit refuses is given up after one admin note; a retry loop over one refused line posted 1182 duplicate comments on TODO-4 and 1169 on TODO-2 in one day, all deleted through `issue.comment_delete`. The runner keeps a plain copy of the bridge at `/home/ubuntu/factory-bridge`: a change lands there by file copy over SSM, then `systemctl restart factory-bridge`. The runner's tmux server can die with the session in it; `factory-session todo /home/ubuntu/projects/factory-todo` on the runner starts it again, and the `todo` session keeps a second window, `shell`, for a plain prompt (Ctrl-b 1 in the browser terminal).
- 2026-09-05: on the runner, `ccp` is an alias for `claude --dangerously-skip-permissions` in `~/.bashrc`, for the shell tabs in the Harness app. The app password is set; the setup page is gone.
- 2026-09-05: decisions on AIPick routing. The bridge reads each ticket and picks the codebase itself, posts "Routed to <project>" and starts; a reply "route to X" at any later time moves the ticket, not only within the first minute. Codebases on the runner first: TODO and Orbit (Orbit from its own clone on the runner, never the user's checkout - this reverses the 2026-09-04 rule that no factory session touches Orbit, for the runner clone alone). The factory acts in Orbit as its own user, Factory, with its own token.
- 2026-09-05: Orbit on the runner: clone `/home/ubuntu/projects/orbit` (main, deploy key `factory-runner`, alias `github.com-orbit`), Postgres 16 container `factory-postgres` on localhost:5432 with `orbit` and `orbit_test`, harness in cloud mode kept out of Orbit's git by `.git/info/exclude`, tmux session `orbit`, Harness app tab "orbit session". `npm run ci` is green there.
