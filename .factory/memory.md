# Memory

Decisions that stay true after the task that produced them. Read the Index at the start of a session. Open an entry with `factory memory show <id>` when a ticket touches it. Write a decision the moment the user makes one with `factory memory add`.

## Index

One line per live decision, newest last. Generated: `factory memory index` rebuilds it. `factory memory supersede` and `factory memory retire` remove a line.

- D001 2026-09-05 - The harness is standalone; the app is optional
- D004 2026-09-05 - Preserve the working host when fixing another host
- D005 2026-09-05 - Check memory and the working baseline before a fix
- D006 2026-09-05 - Do not claim prompt changes provide runtime enforcement
- D008 2026-08-19 - A waiting turn names its wait, once
- D009 2026-08-19 - Verification is agile, not a protocol
- D010 2026-08-19 - The stop hook is supportive, never an enforcer
- D011 2026-08-19 - Proof rounds converge by triage and a cap
- D012 2026-08-05 - The CLI never hardcodes judgement about a project
- D013 2026-08-05 - The agent owns a ticket the whole way to done
- D014 2026-08-05 - next orders by id, not by milestone
- D015 2026-08-05 - Nothing is installed globally
- D016 2026-08-05 - The harness sets guidelines, it does not gate
- D017 2026-08-06 - The stop hook blocks on unstarted work only
- D018 2026-08-09 - AGENTS.md is the agreement; CLAUDE.md is the doorway
- D019 2026-08-08 - Some skills ship with the harness without being part of it
- D020 2026-08-07 - The harness stands alone; the UI depends on it
- D021 2026-08-06 - A question ends the turn
- D022 2026-08-06 - A Stop hook says a thing once and then stays silent
- D023 2026-08-06 - The agent orchestrates; the harness does not schedule it
- D024 2026-08-05 - Design and discussion are separate surfaces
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
- D040 2026-09-01 - One decision engine, one thin adapter per host
- D041 2026-09-01 - All four hosts in the first pass
- D042 2026-09-01 - MCP cannot carry the enforcement half
- D043 2026-09-01 - The .factory/ directory name collides with Factory AI's droid CLI, and we keep
- D044 2026-09-01 - Work proved in one project is not shipped
- D045 2026-09-02 - A skill is the harness's only when its own SKILL.md carries harness: true
- D046 2026-09-02 - Grill the user up front, while they are present: grill, research and check access,
- D047 2026-09-02 - One approval, at the end of grilling: the last grill round ends with the plan in
- D048 2026-09-02 - Cut the ceremony, keep the harness
- D049 2026-09-03 - The software factory, phase 1
- D050 2026-09-03 - A ticket carries its proof
- D051 2026-09-03 - Production is allowed for the factory in some projects
- D052 2026-09-03 - The software factory plan is approved
- D053 2026-09-05 - An attached file is part of the requirement
- D054 2026-09-05 - The factory may push to main
- D055 2026-09-04 - decision - the factory never shares a checkout with a person
- D056 2026-09-04 - decision - Orbit is the ticket system and nothing else
- D057 2026-09-04 - decision - the Harness app gets a web mode served from the VM: the same React page, a N...
- D058 2026-09-05 - decision - one Orbit project, AIPick, under the Beyon workspace, is the factory's only...
- D059 2026-09-05 - decision - the Factory Orbit user gets the email factory@orbit.app
- D060 2026-09-05 - decision - factory features belong in the bridge or cloud Harness
- D061 2026-09-05 - decision - agents need the ability to attach selected images, videos, or other evidence...
- D062 2026-09-05 - decision - evidence must appear as native attachments in Orbit
- D063 2026-09-05 - the user confirmed factory@orbit.app has no mailbox and authorized direct account provi...
- D064 2026-09-05 - the user requires the orchestrator to wait for its own running agents and renders, coll...
- D065 2026-09-05 - Harness repair: scope and guard rails
- D067 2026-09-05 - Every host's wiring is installed always
- D068 2026-09-05 - One engine, one adapter per host
- D069 2026-09-05 - Codex hook trust is the user's step
- D070 2026-09-05 - The .factory name stays
- D071 2026-09-05 - App usability round (M7)
- D072 2026-09-05 - OpenCode runs the engine inside its own binary
- D073 2026-09-05 - goal done is the agent's end of a goal; pause is the user's stop
- D074 2026-09-05 - Tickets are vertical slices, never layers
- D075 2026-09-05 - M7 answers from the plan review
- D080 2026-09-07 - The in-app mark and the web favicon are the whole Dock icon
- D081 2026-09-07 - One cloud Harness setup, the user's own, shared with a colleague
- D083 2026-09-07 - The runner ships Orbit to production from main on the user's ship
- D084 2026-09-08 - Optional project panels start closed
- D085 2026-09-08 - Source Control starts closed beside the board
- D089 2026-09-08 - Show full URLs in Codex replies
- D090 2026-09-08 - Cloud work account and production trial are approved
- D091 2026-09-08 - Contracts production setup is approved
- D092 2026-09-08 - Restore Orbit after the cloud deployment trial
- D093 2026-09-08 - Orbit cloud trial must use the deployed source
- D094 2026-09-09 - Cloud is an interactive workspace with approved deployment
- D095 2026-09-09 - Marketing template reuses the shared harness
- D096 2026-09-09 - Marketing template starts general and covers all marketing
- D097 2026-09-09 - Create a general marketing workspace on the Desktop
- D098 2026-09-10 - Cloud Claude launchers use bypass mode
- D099 2026-09-11 - Orbit deployment skill stays on the cloud runner
- D100 2026-09-11 - Each cloud project gets a Git-ignored deployment skill
- D101 2026-09-11 - Cloud Harness lists only Orbit
- D102 2026-09-11 - Milestone filters before named scopes
- D103 2026-09-11 - The board supports multiple milestone selections
- D105 2026-09-12 - The verify receipt command runs the checks itself
- D106 2026-09-12 - Close the old herdr sessions and start fresh ones
- D107 2026-10-01 - Agents may store secrets in credentials.md
- D108 2026-10-01 - Continue means all active milestones
- D109 2026-10-01 - The main agent picks subagent models
- D110 2026-10-01 - M12 scope and roll-out
- D111 2026-10-02 - Project files and previews live on a separate content origin
- D112 2026-10-02 - Restore the app's harness files and fix the false durability warning
- D113 2026-10-02 - No cloud runner to configure
- D114 2026-10-03 - Do not close or reinstall the app without the user's go
- D115 2026-10-20 - Harness motion film brief
- D125 2026-10-20 - Octa Harness showcase film
- D126 2026-10-20 - A usage limit never stalls the work
- D127 2026-10-20 - Board and terminal split collapses
- D128 2026-10-20 - Usage-limit hand-off plan approved
- D129 2026-10-20 - A freed ticket returns to its own session
- D130 2026-10-23 - Artifacts sort and age filter
- D131 2026-10-24 - Pages open in the app browser, enforced
- D132 2026-10-24 - Artifacts read the whole project
- D134 2026-11-03 - Guidelines, not gates, for agent behavior and the setup audit: no new hooks
- D138 2026-11-04 - Agent setup audit: scope, order, rollout, speed and the v27 install
- D139 2026-11-07 - A UI gets a mock at once, before approval
- D140 2026-11-08 - Agent speed plan H1-H5 approved
- D141 2026-11-08 - memory.md has an index, retire and an archive
- D143 2026-11-08 - Heavy checks run on dev or staging first, else in the laptop queue
- D144 2026-11-09 - Codebase hygiene: plan an audit, a prune rule, a retire rule and session grading
- D145 2026-11-11 - The new editor follows mock A (classic), with change tracking
- D146 2026-11-12 - Plans and explanations are reviewed in Plannotator, one address per review
- D147 2026-11-12 - Harness repair and speed plan approved
- D148 2026-11-12 - Subagents run on Opus 5.5, not on Fable 5.2
- D149 2026-11-12 - Defaults of the stop hook in harness version 35
- D150 2026-11-12 - Version 39 goes to every active project and into the installed app
- D151 2026-11-12 - Plannotator plans open in the Clean look, with no dialog
- D153 2026-11-12 - The Files editor saves on Cmd+S, not on blur
- D154 2026-11-12 - The Files editor names the agent of an uncommitted edit from its transcript
- D155 2026-11-13 - The harness keeps a product small and close to the brief
- D156 2026-11-13 - The Changes view groups by ticket, by agent or by author
- D157 2026-11-13 - The harness cleans up after itself each time
- D158 2026-11-13 - Content that is not product leaves the product repo, and agents know the kinds of waste
- D159 2026-11-13 - Plan approved: a smaller harness that keeps projects clean
- D160 2026-11-13 - The editor runs the light checks of a project, one at a time, on a click
- D161 2026-11-13 - A file path on the Board, in Artifacts and in Source Control has an Open in the editor action

## Entries

### D001 - 2026-09-05 - The harness is standalone; the app is optional

**The harness is standalone; the app is optional.** The user reaffirmed that friends must be able to clone a harness-enabled repo and use its files, CLI, and agent workflow without the app. Any replacement review tool must support the complete standalone review loop. The app may present the same files and commands through an optional interface, but cannot own required state or behavior. This supersedes the app-first review proposal below. Prove the workflow on a clean clone with the app absent.

### D004 - 2026-09-05 - Preserve the working host when fixing another host

**Preserve the working host when fixing another host.** The user confirms Claude Code did not have the reported early-stop problem; Codex did. B010 changed Claude-specific wording too broadly. B011 must preserve Claude's established Stop-hook and background-notification flow, restore the unnecessary Claude-specific changes, and target Codex's wait/result behavior. Shared AGENTS.md carries common goals and completion criteria, not one host's wake-up mechanism. This narrows the earlier same-day cross-runtime wait decision and follows the 2026-09-01 thin-adapter decision.

### D005 - 2026-09-05 - Check memory and the working baseline before a fix

**Check memory and the working baseline before a fix.** Before behavioral changes, identify relevant decisions, the failing host, the working hosts, and the exact failing case. Trace shared files and generated copies before editing. Put preservation of working behavior in the ticket's Done when list and run its regression checks. A passing general test suite does not prove a host-specific wait flow. Do not replace or extend another host's behavior without evidence that the change is needed.

### D006 - 2026-09-05 - Do not claim prompt changes provide runtime enforcement

**Do not claim prompt changes provide runtime enforcement.** For the Codex fix, verify the installed host's actual wait and continuation capabilities. Prove child completion, wait timeout handling, a real credential blocker, and user stop. Preserve the user's stop and existing permission limits. If a runner adapter is required, name it and its deployment scope before changing external state. B011 records the accepted correction plan; it is not implemented yet.

### D008 - 2026-08-19 - A waiting turn names its wait, once

**A waiting turn names its wait, once.** Rejected "end the turn with no text": the
  agent ends a waiting turn by saying in one line what it is waiting on, then repeats nothing on
  later turns while the wait holds. Visibility without status churn.

### D009 - 2026-08-19 - Verification is agile, not a protocol

**Verification is agile, not a protocol.** No deadline contract: the one hard rule
  is that a parent never sits blocked on a verifier (spawn tracked, keep working, read the report
  when it lands). A quiet verifier is noted and the work continues - a later pass catches what a
  lost one missed. The verifier writes findings to `.factory/artifacts/verify-<id>.md` as it goes,
  so partial findings survive. One blind pass per ticket is guidance, not enforcement.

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

### D012 - 2026-08-05 - The CLI never hardcodes judgement about a project

**The CLI never hardcodes judgement about a project.** It reports the state of the
  board and hands back an instruction telling the agent what to weigh. It does not inspect source,
  scan for known filenames, or guess what a project is. A heuristic list of "legacy work files"
  (`TODO.md`, `ROADMAP.md`, `adr/` ...) was built into `next` and then removed for this reason:
  the CLI is feedback for the agent, and the agent does the judging. Anything the harness wants an
  agent to consider belongs in a `hint`, in AGENTS.md, or in a skill, never in a lookup table.

### D013 - 2026-08-05 - The agent owns a ticket the whole way to done

**The agent owns a ticket the whole way to `done`.** No human moves the board. This
  removed a deadlock where `blocked-by` was satisfied only by `done/` while `done/` required a
  human, so the loop stalled on its first blocked chain.

### D014 - 2026-08-05 - next orders by id, not by milestone

**`next` orders by id, not by milestone.** A milestone groups related tickets, like an
  epic; it is not a priority. Ordering by it parked every milestone-less ad-hoc ticket behind an
  entire epic. Tickets are the unit of work and never need a milestone.

### D015 - 2026-08-05 - Nothing is installed globally

**Nothing is installed globally.** `create` and `init` copy the CLI into the project
  with a `./factory` shim, so a project is self-contained and works anywhere node runs. Cost: the
  harness improving does not update projects already made.

### D016 - 2026-08-05 - The harness sets guidelines, it does not gate

**The harness sets guidelines, it does not gate.** `verify`, `inspect`, `doctor` and
  `factory.json` were all removed. The project owns truth through its own test, lint and build
  commands; AGENTS.md and the skills own behaviour; the CLI owns work state only.

### D017 - 2026-08-06 - The stop hook blocks on unstarted work only

**The stop hook blocks on unstarted work only.** A ticket in `in-progress` is being
  built, often by a delegated agent, and the turn has to end so that result can wake the agent.
  Blocking there demanded work it had already taken and could not comply with until the subagent
  reported, so it answered identically every turn until the budget ran out. In-flight work now gets
  a non-blocking reminder instead.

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

### D020 - 2026-08-07 - The harness stands alone; the UI depends on it

**The harness stands alone; the UI depends on it.** madhoob-harness works with
  nothing but node and a terminal - the CLI, AGENTS.md, the skills and the hook are the whole
  product, and an agent never needs the UI to use them. madhoobing-harness-ui is a viewer and a
  driver: it reads `.factory/` and shells the project's own `./factory`, so removing the app leaves
  every project working. The dependency runs one way, and every change is judged by it: nothing goes
  into the harness to serve the UI, and the UI adapts to whatever the harness does.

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

### D024 - 2026-08-05 - Design and discussion are separate surfaces

**Design and discussion are separate surfaces.** Lavish (`plan-review`) is for plans,
  comparisons and open decisions. A UI mock is never shown through it: `design-mock` builds a
  standalone, self-contained page the user opens and meets as a product, because a design framed
  inside a review tool gets judged as a document rather than as the thing it will become.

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

### D040 - 2026-09-01 - One decision engine, one thin adapter per host

**One decision engine, one thin adapter per host.** The stop decision is nine
  branches about the board and nothing about any host, so it becomes `.factory/hooks/engine.mjs`,
  and each host gets an adapter that maps its payload in and its output shape out. The order is
  deliberate: the blind spot found in B001 lives in the decision logic, so it is fixed in the
  engine before any porting, or it gets copied four times.

### D041 - 2026-09-01 - All four hosts in the first pass

**All four hosts in the first pass** - Claude Code, Codex, Cursor CLI and OpenCode.
  The user's call. Codex, Cursor and OpenCode are all installed on this machine and all three can
  steer a stopped agent, verified by research on the day.

### D042 - 2026-09-01 - MCP cannot carry the enforcement half

**MCP cannot carry the enforcement half.** It is reactive by normative rule: a server
  answers the model and never drives it, and the current revision closed the remaining server-push
  channels. MCP can expose board commands as tools, which buys discovery, not enforcement. A model
  can decline to call a tool. It cannot decline a Stop hook.

### D043 - 2026-09-01 - The .factory/ directory name collides with Factory AI's droid CLI, and we keep

**The `.factory/` directory name collides with Factory AI's droid CLI, and we keep
  it.** The user's call: renaming migrates every project, every hook path, the CLI, the UI and the
  docs, for a tool we do not use. Recorded so the collision is an accepted risk rather than a
  forgotten one. Revisit if a project ever needs both tools at once.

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

### D049 - 2026-09-03 - The software factory, phase 1

The software factory, phase 1. An Orbit ticket becomes harness work on a runner and
  comes back as a verified, deployed feature with evidence attached. Decisions: runtime is Claude
  Code on the user's Max plan through setup-token; the runner is an EC2 VM in the work AWS account
  from day one; the first project wired is Orbit itself; the spend cap is 50 dollars per ticket,
  and at the cap the agent commits, posts its state to the admin, and waits. Requester questions
  go to the ticket as comments; access, credentials and environment questions go to the admin.
  Production deploys always wait for a human. Bassam is bypassed: the runner talks to Orbit through
  a PAT on /api/v1/actions and MCP.

### D050 - 2026-09-03 - A ticket carries its proof

A ticket carries its proof. A `## Evidence` section, same shape as Checks and Commits,
  one dated line per file: path and what it shows. On a move to review or done the CLI links any
  file under `.factory/artifacts/` whose name carries the ticket id; `ticket evidence <id> <path>
  "<what>"` adds the rest. A git-ignored file is marked local only. Milestones get the same section.
  The app renders it under Checks: images inline, a video player, a link for a report.

### D051 - 2026-09-03 - Production is allowed for the factory in some projects

Production is allowed for the factory in some projects. The gate is a human comment
  that says ship, plus the destructive-command hook, not a role that cannot reach production. The
  runner's instance role carries what each project's deploy needs. Verified: the deepseek-harness
  EC2 (t3.large, Ubuntu 24.04, role dsh-harness-role with SSM and Bedrock only) was reached through
  SSM with no key, so an instance role with no pasted credentials is the mechanism. That box serves
  two live DeepSeek Harness web instances behind Caddy and has no AWS CLI, gh, Claude Code or
  browser; the recommendation is a new instance for the runner, not a share.

### D052 - 2026-09-03 - The software factory plan is approved

The software factory plan is approved. The runner is a new EC2 instance, not the
  deepseek-harness box. Headed, not headless: one tmux session per harness project on the machine,
  served to the user's browser over Tailscale; the bridge types into the same session. Cloud mode
  is a switch in `.factory/config`. Production is per project, on a human ship comment.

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

### D056 - 2026-09-04 - decision - Orbit is the ticket system and nothing else

decision - Orbit is the ticket system and nothing else. No harness file, no clone, no factory session touches `~/Documents/Projects/orbit`. The bridge is the product: it polls Orbit and drives harness projects in their own folders. The ORBIT project is no longer a bridge target; the first target stays TODO at `~/Documents/Projects/factory-todo`. The night's Orbit board is kept as text under `.factory/archive/orbit-factory-board/`. The bridge's token lives in `~/.factory-bridge/env`, placed unread.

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

### D065 - 2026-09-05 - Harness repair: scope and guard rails

- The user approved the repair plan in `.factory/plans/harness-repair-2026-09-05.html` with these changes: minimum takeover (atomic claim plus one explicit takeover command, no liveness detection), no process-comparison experiment, no Lavish replacement. Order: instruction conflicts, B001 claims, B011 Codex wait, F001 engine, F002 Codex adapter, F004 OpenCode adapter. Cursor (F003) stays in M1 but is not in this pass.
- The user has other projects open right now that run this harness. Do not touch them: no `factory update` on any existing project, no change to `~/.claude`, `~/.codex`, or `~/.config/opencode`, no global hook. Every live host proof runs in a fresh scratch project under the session scratchpad.

### D067 - 2026-09-05 - Every host's wiring is installed always

**Every host's wiring is installed always.** `create`, `init` and `update` ship the wiring for every host the harness supports, with no `--host` flag. An unused `.codex/hooks.json` or OpenCode plugin costs nothing at runtime, and a flag is one more way to be half-installed. A hook file a version retires is removed by `update` when it matches a shipped version, so the old and the new never fire side by side.

### D068 - 2026-09-05 - One engine, one adapter per host

**One engine, one adapter per host.** The stop decision lives in `.factory/hooks/engine.mjs` and names no host. Each host gets a thin adapter that reads its payload and writes its output shape: `claude.mjs`, `codex.mjs`. A fix to the decision is made once and every host inherits it. Cursor CLI (F003) is not in this pass.

### D069 - 2026-09-05 - Codex hook trust is the user's step

**Codex hook trust is the user's step.** Codex runs a hook only after a person trusts it with `/hooks`, and an edit to the script invalidates that trust. An untrusted hook does not fire and says nothing. The harness does not bypass this; `--dangerously-bypass-hook-trust` is for a scratch proof only. Proved live on codex-cli 0.153.4: the Stop hook blocks, Codex continues and does the board work, the budget of 6 ends a stalled loop, and `./factory pause` wins.

### D070 - 2026-09-05 - The .factory name stays

**The `.factory` name stays.** Factory AI's droid CLI also uses a `.factory` folder. We do not use that tool, so the collision is accepted and recorded rather than migrated.

### D071 - 2026-09-05 - App usability round (M7)

- The user asked on 2026-09-05 for: a less cluttered Artifacts page (design left to the agent), an in-app viewer, copy and paste, a password-manager extension in the app browser, and a new app icon. Order: finish the loop repair (F004, C001) first, then this.
- **Viewer scope.** Open inside the app: text (md, txt, json, code), PDF, and Office (docx, xlsx) as a read-only preview. Everything else opens in the system app. The viewer must stay light on resources: render on demand, no heavy libraries loaded at startup, one document at a time.
- **Copy and paste.** Needed in the browser tab and in the artifact viewer. The terminal tabs were not named.
- **App icon.** A pixel-art character with an agentic feel, an octopus, in the spirit of the Claude Code mascot. Generated with the Codex CLI image tool; the user picks from options before it ships.

### D072 - 2026-09-05 - OpenCode runs the engine inside its own binary

**OpenCode runs the engine inside its own binary.** There `process.execPath` is `opencode`, not node, so the engine hands the CLI to the node on PATH when the runtime is not node or bun. The idle event that ends a pushed turn arrives before the prompt call returns, so the plugin never waits on that call. A one-shot `opencode run` exits before the pushed turn starts: the plugin needs the app or `opencode serve`. Proof: `.factory/artifacts/F004-opencode-live.txt`.

### D073 - 2026-09-05 - goal done is the agent's end of a goal; pause is the user's stop

**`goal done` is the agent's end of a goal; `pause` is the user's stop.** The blind verification found Codex and OpenCode agents running `./factory pause` to end a push for work outside their goal, because nothing else told the hook the goal was over. `./factory goal done "<summary>"` now writes a per-session marker the engine allows on, and puts the summary in progress.md. `pause` records the session that set it and `next` names it on resume. (B012)

### D074 - 2026-09-05 - Tickets are vertical slices, never layers

**Tickets are vertical slices, never layers.** The user asked, after Matt Pocock's tracer-bullets clip, whether the harness cuts work vertically. It did so by habit and had no written rule. Now the grill skill's ticket step and the harness-cli ticket format say it: a ticket crosses every layer it needs and ends in something a person can see or run, the first slice is the thinnest path, and a ticket named after a layer is the smell.

### D075 - 2026-09-05 - M7 answers from the plan review

**M7 answers from the plan review.** Icon: octopus 1, the builder with tools (F036). The artifacts page keeps the current grid and adds the list-with-viewer layout behind a toggle (F033). No password manager in the app browser: the user said "dw about it". Instead the app shows `.factory/credentials.md` to the user beside the `Try it yourself` strip, so the person sees the values; the agent still never reads that file (C006 rescoped). OnlyOffice was asked about for docx: it is a document server, too heavy for the resource rule; mammoth stays.

### D080 - 2026-09-07 - The in-app mark and the web favicon are the whole Dock icon

The user saw the head crop as cut off on 2026-09-07. The mark in the top bar and the favicon are now the Dock icon itself, the whole octopus in its rounded square, rendered at mark size by scripts/make-icon.mjs. One icon everywhere.

Supersedes: D079

### D081 - 2026-09-07 - One cloud Harness setup, the user's own, shared with a colleague

On 2026-09-07 the user chose no named users yet: the colleague signs in with the user's password and works in the user's orbit session on the runner, under the user's Claude login. Named users scoped to one project and a tab per person are parked until the user asks. The setup itself must be proved working first, which M8 did.

### D083 - 2026-09-07 - The runner ships Orbit to production from main on the user's ship

Decided 2026-09-07. factory-door was merged into main and pushed the same day, so main is Orbit's production source: commit 78ea914 is on it. The session on the runner builds Orbit's image and restarts the ECS services in orbit-prod when the user says ship on a ticket, through the instance role factory-runner-role and nothing else. Every deploy tags the image with the commit and as latest, so a rollback is a retag of an older image as latest and a restart. An image rollback does not undo a database migration.

Supersedes: D082

### D084 - 2026-09-08 - Optional project panels start closed

Source Control and the Try it yourself and credentials box start closed by default. The user opens them with their toggles when needed.

### D085 - 2026-09-08 - Source Control starts closed beside the board

Source Control remains a toggleable panel between the board and terminal with changes, diffs, staging, commits, and outgoing commits. The user now wants it closed whenever a project opens, instead of restoring saved visibility. The commit graph remains a later extension.

Supersedes: D078

### D089 - 2026-09-08 - Show full URLs in Codex replies

The user wants full copyable URLs and actual login steps, not URLs hidden behind Markdown labels. Apply this preference in personal Codex instructions. Distinguish documentation links from real account login URLs.

### D090 - 2026-09-08 - Cloud work account and production trial are approved

The user authorizes installing ccw on the existing cloud runner, using computer use to sign in as ali.almadhoob@beyon.com with Outlook verification, and asking Claude through the browser to implement and deploy an Orbit2 title change. Diagnose and fix cloud Harness slowness, including an EC2 upgrade if measurements justify it. No further approval gate is required for this scope. Preserve the personal account and existing work.

### D091 - 2026-09-08 - Contracts production setup is approved

The user chose existing Contracts production and approved completing the cloud development setup without further approval gates. Configure scoped deployment access and tests. The explicit production trial in the current request is Orbit2, not a Contracts application release. Do not deploy an unrelated Contracts change.

Supersedes: D087

### D092 - 2026-09-08 - Restore Orbit after the cloud deployment trial

The user has signed in with ccw. Test a cloud Claude title change to Orbit2, deploy it, and capture production browser proof with the URL visible. Then restore the title to Orbit, deploy, and verify it. Avoid computer use except where needed for proof. This replaces the earlier request to leave Orbit2 deployed.

### D093 - 2026-09-08 - Orbit cloud trial must use the deployed source

The runner branch chore-title-orbit1 is older than production image 5fb9ac7. Do not deploy that branch. Build the title-only trial from the exact deployed commit in a separate worktree. Preserve the existing checkout and sessions. Restore the original production image after proof.

### D094 - 2026-09-09 - Cloud is an interactive workspace with approved deployment

The user approved the cloud simplification plan on 2026-09-09. Upgrade the existing runner to an 8-vCPU, 32-GiB general-purpose VM. Make direct cloud work behave like local Harness, preserve optional Orbit automation, align harness folders and versions, complete the prepared Orbit deployment, and prove a real task locally and in cloud. Add yas as a separate Claude login profile without changing ccp or ccw. Build and deploy authorizes the agreed project release without another routine approval. Preserve existing project work and account credentials.

### D095 - 2026-09-09 - Marketing template reuses the shared harness

Discuss the marketing template before implementation. Keep the shared factory memory, tickets, grilling, and verification concepts. Reuse existing marketing skills and useful parts of batelco2. Keep company details separate so each company can customize the template. Build only missing parts. The user does not want Lavish as a requirement for this marketing workflow. Use Luna agents to assess the supplied sources.

### D096 - 2026-09-09 - Marketing template starts general and covers all marketing

The user wants a general marketing template with no company setup yet. The template guides each future user through grilling to configure their company, goals, channels, tools, and working rules. Scope covers all marketing activities, not only images or content generation. There is no Batelco plan to request. The batelco2 project is a reference for reusable production methods only. This clarifies D095. Continue discussion before implementation.

### D097 - 2026-09-09 - Create a general marketing workspace on the Desktop

After the marketing template implementation and verification, create /Users/alihussain/Desktop/marketing from that template. Keep it company-neutral and ready for setup through grilling. Do not configure a company or provider account.

### D098 - 2026-09-10 - Cloud Claude launchers use bypass mode

The user requests bypass-permissions mode, not auto mode, for ccw, ccp, and yas on the existing cloud Harness runner. Preserve their separate account profiles, credentials, and running sessions. This changes launcher permissions only, not AWS access or project deployment scope.

### D099 - 2026-09-11 - Orbit deployment skill stays on the cloud runner

The user wants cloud Orbit agents to use orbit-release through a cloud-only skill. Do not install this skill in local agent catalogs or shared templates. Do not remove other cloud projects without resolving the keep list and deletion scope.

### D100 - 2026-09-11 - Each cloud project gets a Git-ignored deployment skill

After a cloud project has its release command and access set up, create a project-specific deployment skill on that runner and ignore it in Git. Keep it out of shared templates and local setups. Apply to Orbit now; do not configure other projects before their setup.

### D101 - 2026-09-11 - Cloud Harness lists only Orbit

The user requests only /home/ubuntu/projects/orbit in the cloud Harness list. Hide factory-todo, harness-proof-cloud, madhoobdev, madhoobing-harness, orbit-C016, and todolist. Preserve all folders and agent services. A later explicit add can restore a hidden project.

### D102 - 2026-09-11 - Milestone filters before named scopes

The user chose milestone filtering only for now. The board must also show what each milestone is about. Keep legacy projects compatible. Named scopes and session filters are outside this change.

### D103 - 2026-09-11 - The board supports multiple milestone selections

The user requires multiple milestone selections. Show tickets from any selected milestone and keep each selected milestone description available. Named scopes remain outside this change.

### D105 - 2026-09-12 - The verify receipt command runs the checks itself

The user chose that ./factory verify run executes each named check, records the real exit codes, the full commit, the worktree hash and the environment, and writes the repository-wide receipt. This replaces the rule that the CLI never runs checks: it runs a check only when the agent asks for a receipt. A caller-reported receipt is weaker proof, and M10 showed the reminder needs a trusted anchor.

### D106 - 2026-09-12 - Close the old herdr sessions and start fresh ones

The user chose fresh herdr sessions for the rebuilt app instead of loosening the legacy reuse rule. The old project-name sessions, including the idle agents in Agentic-lab and atlas-platform, are closed before the install. The rebuilt app opens new hashed sessions.

### D107 - 2026-10-01 - Agents may store secrets in credentials.md

When the user tells it to, an agent stores a secret the user pasted in .factory/credentials.md. The file stays gitignored and is never committed or pushed. The agent never prints the value. This replaces the rule that agents never write credentials.md. Why: the old rule cost hours in orlan-claude (npm token) and Agentic-lab, and the user overrode it there (D094, D159).

### D108 - 2026-10-01 - Continue means all active milestones

When the user says cont or continue, the session goal is every active milestone on the board, not only the last ticket. Why: agents read cont too narrowly and stopped with work left (orlan-claude, igrafx-trial).

### D109 - 2026-10-01 - The main agent picks subagent models

The harness hard-codes no model names. The orchestrator picks the model and effort for each subagent by the risk and size of the work, in whatever runtime it runs (Claude Code, Codex, OpenCode). Why: the user runs several runtimes and does not want models fixed in the harness.

### D110 - 2026-10-01 - M12 scope and roll-out

The user approved M12 (agents keep going, safely) on 2026-10-01 with all suggestions: CLI status and a status line now, the app status panel later after a mock; after the M12 blind verification, run factory update on orlan-claude, Agentic-lab and igrafx-trial, one commit each; supersede orlan D071 and Agentic-lab D184 and D197 there as now harness rules. Deferred: Orbit allowlist, stricter cloud-guard, preview origin, bridge reliability, marketing template, ids after 999.

### D111 - 2026-10-02 - Project files and previews live on a separate content origin

2026-10-02, the user asked the agent to pick the best fix for the /preview risk and the /files relative-asset trade-off. The web app serves /files and /preview from a second port (a separate origin) with an unguessable token in the path instead of the login cookie. That origin cannot open /ws, and pages there load their relative images and CSS. This replaces the sandbox-only fix of B033 and closes audit S8.

### D112 - 2026-10-02 - Restore the app's harness files and fix the false durability warning

2026-10-02, agent's pick on the user's word: the madhoobing-harness-ui harness files removed on 2026-09-29 by an unknown process are restored from git and updated to version 21. The 'board is NOT durable' warning that named Agentic-lab .gitignore line 157 is a harness bug: that line is a negation that keeps the files in git. The harness fixes its check; the project's rule stays.

### D113 - 2026-10-02 - No cloud runner to configure

2026-10-02: the user says the CloudFront cloud runner is likely destroyed. The --content-origin and --preview-origin setup for it is dropped, not pending. If a runner comes back, the setup is in factory-bridge/README.md.

### D114 - 2026-10-03 - Do not close or reinstall the app without the user's go

2026-10-03: the user is working in the open Harness app. Do not quit, restart or reinstall it until the user says go. The M14 build waits in madhoobing-harness-ui/dist/mac-arm64/Harness.app (C031).

### D115 - 2026-10-20 - Harness motion film brief

Narrated film, 60-75 s, warm light canvas, rebuilt UI. Audience: LinkedIn and X, a personal story: a software factory built in free time. Render on AWS Lambda.

### D125 - 2026-10-20 - Octa Harness showcase film

2026-10-20, all film decisions in one place. A 50 s narrated showcase of Octa Harness for LinkedIn and X, in the user's cloned Higgsfield voice Ali-voice-v2. Contrast: a native agent in grey, then Octa Harness in colour. Show outcomes only, never the mechanism: no file paths, CLI commands, hook text or skill file format. No 'built in my free time', no personal name, no host count. Real logos of Claude Code, Codex, OpenCode, Cursor, Pi and Gemini CLI show as supported, by the user's choice, after being told only the first three work today. The usage-limit hand-off merges into the switch-agents beat. End card: 'You direct. Agents build. Octa Harness.' with the six logos. Replaces D116-D124.

Supersedes: D116

### D126 - 2026-10-20 - A usage limit never stalls the work

2026-10-20 user decision: when an agent session hits its usage or session limit, Octa Harness knows which ticket that session holds, and another agent host or account the user has picks the work up where it stopped. The work must not wait for the limit to reset when another agent is free.

### D127 - 2026-10-20 - Board and terminal split collapses

2026-10-20 user decision: in the app, the board and terminal split collapses either way: collapse the board to give the terminal the full width, or the terminal to give the board the full width, and expand it again.

### D128 - 2026-10-20 - Usage-limit hand-off plan approved

2026-10-20: user approved the F053 plan and asked to keep it simple. Phase 1 (F053): factory session limited frees the session's tickets at once with a Hand-off note; Claude Code StopFailure, Codex log and OpenCode session.error adapters; a woken limited session does not take the ticket back. Phase 2 (F055): an ordered backup-agents list in the app, same agent on another account first; nudge a live backup or start one; if all are limited, wait and resume at the earliest reset. Plan page: .factory/plans/F053-usage-limit-handoff.html

### D129 - 2026-10-20 - A freed ticket returns to its own session

2026-10-20 default for F053: when a limited session wakes and no other session took its freed ticket, next gives the ticket back to it. The no-take-back rule holds only after a takeover. This suits a user who runs one agent.

### D130 - 2026-10-23 - Artifacts sort and age filter

The artifacts panel gets a sort menu (newest, oldest, name A-Z and Z-A, size large and small) and age chips (today, 7 days, 30 days, older). Kind grouping goes away from the sort. The choice is remembered per project. The desktop app is not rebuilt until the user says go. Why: the user wants to find old artifacts and order them.

### D131 - 2026-10-24 - Pages open in the app browser, enforced

Each terminal and herdr pane the app starts gets an open wrapper first on PATH and BROWSER set to it. A URL or a local html, htm, svg or pdf file goes to .factory/state/browser.url and opens in the app browser. All else goes to /usr/bin/open. Why: agents ran open <url> and pages went to the default browser (Brave).

### D132 - 2026-10-24 - Artifacts read the whole project

The Artifacts panel walks the whole project from the root, also git-ignored folders. Outside .factory/artifacts it lists only files a person can view: pages, images, videos, PDF and Office files. It skips node_modules, .git, hidden folders and build output. Why: agents save deliverables in other folders (igrafx-trial videos/), and the panel missed them.

### D134 - 2026-11-03 - Guidelines, not gates, for agent behavior and the setup audit: no new hooks

Agent misbehavior gets a fix in the agreement or a skill, not in a deny-hook (D007: a PreToolUse hook against sleep polls was rejected as not needed). The Agent Setup Audit fixes follow the same rule: no cloud-guard change (H11), no strict gate (H5), no global hooks (K1, K2). Proof before ready (check D) is an AGENTS.md rule that verify checks. Source: the user's Lavish comments on the Agent Setup Audit v5, 3 Nov 2026.

Supersedes: D007

### D138 - 2026-11-04 - Agent setup audit: scope, order, rollout, speed and the v27 install

Fixes go only to Madhoobing-harness and the 8 projects in the harness app; other projects are audited only. The agreement splits: AGENTS.md holds the harness part only and factory update always refreshes it; each project's own lines move to .factory/project.md, which update never touches; AGENTS.md imports it; update never overwrites an edited AGENTS.md but names the extra lines to move; it keeps the Next.js block that next dev writes. Speed comes first: always on are only the project.md split, three short rules (a bent limit is a question, a warning is never cut, list the proof before ready) and the target loop when a milestone sets a target. red-team-review, with the repo trust check, ships in every project but only the user starts it (/red-team-review); the harness and agents never start it. judge runs only as the score command of a target the user set. One heavy build at a time applies only with --heavy. Order: M15 (audit) first, then hill-climb goals. Milestone A may extend engine.mjs; that is not a new hook. Clean-up packs client work into local zips; nothing goes to GitHub. Milestone A open questions take the recommended defaults: all 6 tickets, push until met or plateau or run cap, plateau 5 runs, judges are runtime subagents plus Codex when installed, remote VMs parked. Source: the user's answers, 3 Nov 2026. Default taken by the agent (reversible): in the instruction priority list, .factory/project.md ranks below product decisions in memory and above the general harness rules. 2026-11-04: the user said go to rebuild and reinstall the Harness app with harness version 27 (meets D114). The F063 rollout covers only beyonway-surf for now; the other 7 projects wait.

Supersedes: D137

### D139 - 2026-11-07 - A UI gets a mock at once, before approval

2026-11-07: during grilling, the agent builds the local mock for each new visible interface at once, without asking, and asks its questions with the mock open. A mock is local and easy to undo, so it needs no approval. The user can say no mock. The clear part of a request starts at once; only the unclear part waits for an answer. Replaces the offer-a-mock rule. Source: the user, after the orlan-claude F196 mock waited for go.

Supersedes: D025

### D140 - 2026-11-08 - Agent speed plan H1-H5 approved

On 2026-11-08 the user approved the agent speed plan (.factory/plans/agent-speed-feedback.html), from the orlan-claude feedback. Keep the rule of D104: speed never weakens proof, and independent verification stays at high-risk and integration boundaries. The 5 changes: H1 memory retire and an archive; H2 a shipped parallel-agents skill and ./factory slot take; H3 a heavy: setting in .factory/config, default 1, with a lock for each machine; H4 a Known red checks section in project.md; H5 cheap e2e runs (reuse a running stack, run the specs of the changed surface, full suite at a boundary) and clean-up: an agent stops each container, server and process it started when its ticket or session ends, a shared stack stays up until the last user, and container names start with the agent's slot. The user approved the plan without answering the 4 questions, so the recommended answers hold: keep the cap at 120, the skill and the slot command, heavy default 1, version 29 goes to the harness, then orlan-claude and Agentic-lab after a hand check of their uncommitted harness files. The other 6 projects wait.

Supersedes: D104

### D141 - 2026-11-08 - memory.md has an index, retire and an archive

Replaces D076 (H1 of the agent speed plan). The index has one dated line for each decision that is still true, capped at 120 lines, and each session reads the index alone. supersede retires a decision that a new one on the same topic replaces. retire removes a decision that is no longer true and that nothing replaces. Superseded and retired entries move to .factory/memory-archive.md with all their text, and memory show still finds them. Do not merge unrelated decisions to free a line. Project skills stay the agent's own, as in D076: the agent writes them without approval, and update never touches them.

Supersedes: D076

### D143 - 2026-11-08 - Heavy checks run on dev or staging first, else in the laptop queue

2026-11-08: the user decided where heavy checks run. When the project's dev or staging environment can run a check, run it there, and build nothing on the laptop. A deploy there still needs deploy: in .factory/config. Otherwise the check runs on the laptop, through ./factory verify run --heavy, so it waits its turn with the heavy checks of the other projects. The full e2e on the laptop starts its stack, runs and stops its stack in one heavy command, so the stack closes after. While a heavy check waits, the agent runs the light checks and continues other work. .factory/project.md names where each heavy check runs. Applies to every harness project from version 30.

Supersedes: D142

### D144 - 2026-11-09 - Codebase hygiene: plan an audit, a prune rule, a retire rule and session grading

On 2026-11-09, after read-only audits of 15 projects, the user chose: (1) plan a harness clean-up mechanism with all 3 parts - ./factory audit (a read-only report), a prune command for old local proof files, and an agreement rule that a ticket that retires a feature also removes its code; (2) add the video idea (Ben Holmes, Warp): grade a sample of past sessions against rubrics and propose skill fixes as tickets; (3) do the project clean-ups now: free disk (show the list first), close stale tickets (the user approves the list), open tickets to remove retired code in orlan and Agentic-lab, commit the half-applied harness updates in atlas, cg-dev and igrafx; (4) archive blueprism-port, factory-todo and marketing-research to an Archive folder, delete nothing. Why: the audits found most decay in the agent setup (stale tickets, retired features in code, 58 GB of old proof files, uncommitted harness updates), and nothing in the harness checks for it.

### D145 - 2026-11-11 - The new editor follows mock A (classic), with change tracking

On 2026-11-11 the user chose mock A (.factory/artifacts/design/editor-a-classic.html) as the direction for the new Files editor: the VS Code-like frame (activity bar, tree, tabs, breadcrumbs, minimap, split, status bar), and memory efficient. The user asked how changes are tracked, so the editor also gets a Changes view. Engine recommendation: CodeMirror 6, because it draws only the visible lines and is much smaller than Monaco. Mocks B and C stay as a record.

### D146 - 2026-11-12 - Plans and explanations are reviewed in Plannotator, one address per review

On 2026-11-12 the user chose Plannotator in place of Lavish for the harness skill plan-review: 'i want everything in 1 localhost ... lets make it as the skill instead of lavish'. Rules: (1) all pages of one review open in ONE Plannotator session at one fixed port (4390, then 4391 to 4399 when busy), never one session per page. (2) The page is a short markdown plan by default, or a visual page made with the visual-explainer skill when a picture explains it better. The user's standard for a page: understood in about 10 seconds, big pictures and few words. (3) The command is 'plannotator annotate <files> --gate --json' with PLANNOTATOR_SHARE=disabled. No Plannotator Inbox, no plugin, no hook. The server runs only during a review. (4) The harness installs nothing: when the plannotator binary is missing, the skill names the install command and hands over the file path. (5) Lavish, the codex-lavish hook and the Lavish panel of the app go away in the same change or a follow-up ticket. Why: the user did not like how pages explained things in Lavish, the Lavish poll broke 5 times in one week, and Plannotator also reviews markdown and diffs. Measured: Lavish 49 MB and Plannotator 117 MB, only while a review is open.

Supersedes: D027

### D147 - 2026-11-12 - Harness repair and speed plan approved

On 2026-11-12 the user approved the plan in one Plannotator review (4 pages: harness-vs-plain, harness-upgrade, the editor mock editor-a-changes, forge-vs-madhoob). The user chose no option in the page decisions, so the page defaults are the plan: (1) the 8 changes in the page order - questions do not stop work and the stop hook sends a macOS notification (harness level, no app needed, the user's words: 'can we keep them at harness level'), a working result on day one, the agent tries before it hands a step over, done means seen working, less record keeping, the stop hook pushes only when it helps, tickets side by side with a claim guard, plain words and a real README; (2) six steps: today (memory cap as a warning, downgrade guard, Chrome off by default, app reinstall), safe releases, speed and behavior, true record, the rest, roll out and measure again; (3) one harness version per step, rolled to orlan-claude and Agentic-lab first, my-marketing last with a folder copy; (4) the editor of mock A with change tracking is built after the 8 changes. Each bug gets a test that fails first. The plan pages are in .factory/plans/.

### D148 - 2026-11-12 - Subagents run on Opus 5.5, not on Fable 5.2

On 2026-11-12 the user said: 'can u spin opus 5.5 agents to do the work' and 'don't use fable 5.2 subagents'. Each subagent that the orchestrator starts in this project uses the model Opus 5.5. Why: Fable 5.2 agents hit the usage limits (a weekly limit on 2026-11-11 and a 5-hour limit on 2026-11-12) and stopped in the middle of the work.

### D149 - 2026-11-12 - Defaults of the stop hook in harness version 35

Agent defaults, to confirm. (1) Todo work behind running background jobs is pushed when the free todo tickets are more than the jobs: each job can hold one ticket. (2) A job that still runs at the end of the turn after its timeout push counts as checked and healthy, and is not pushed for its timeout again. (3) The system notification covers questions from factory ask only, not ticket waits, so tests with waits never notify. (4) A plain next lifts a pause only from the session that set it or from a shell with no session; goal continue lifts any pause. (5) A session with no known goal counts every free ticket as goal work while a question is open; --blocks-goal says the goal waits.

### D150 - 2026-11-12 - Version 39 goes to every active project and into the installed app

On 2026-11-12 the user said: update all and install the new version. Scope: the 9 active projects (Agentic-lab, orlan-claude, docker-manged-agent, igrafx-trial, beyonway-surf, atlas-platform, cg-dev, orlan-codex, my-marketing) and the app in /Applications. The archived projects stay as they are. Why: the agents in the old projects did not know the try-first rule and asked for a browser extension.

### D151 - 2026-11-12 - Plannotator plans open in the Clean look, with no dialog

On 2026-11-12 the user chose Clean for 'Choose how plans look' and wants it always. Plannotator keeps the choice in cookies of the localhost host, so the app browser sets these cookies itself. Why: the dialog came back in the app browser and stopped the review.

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

### D159 - 2026-11-13 - Plan approved: a smaller harness that keeps projects clean

On 2026-11-13 the user approved the plan in .factory/plans/clean-verify-editor-plan.md in the chat: 'alright perfect man i want you to make the harness perfect'. The user answered one question on the page (the business/ folder leaves orlan-claude) and chose no other option, so my recommendations on the page are the plan: board ids leave text for users and models and stay in comments; a second agent for user-facing tickets as a warning, not a refusal; a Codex check at a milestone end where Codex is installed; order 0, 1, 2, 3, 5, then 4; ECC gives 3 ideas and 1 optional skill, no install; full plan, then measure, then remove what did not earn its cost; host wiring only for hosts on the machine (this replaces D067 for new installs); browser merges into browser-qa and adopt becomes optional; each review gets its own address. Rule of the plan: each harness version ships smaller than the one before. Part 6 (the test of one app on Forge and on Madhoob) spends money on AWS and model calls, so it waits for the user's explicit go.

### D160 - 2026-11-13 - The editor runs the light checks of a project, one at a time, on a click

The Problems panel of the Files editor runs the bullets of the '## Checks' section of .factory/project.md whose label names tests, lint or type check, and not end-to-end, heavy, stack, slot or where. Each command in backticks is one command. When the section names none, it runs the typecheck, type-check, check-types and lint scripts of package.json with the package manager of the lockfile. A run starts only on the Run checks click, in the project folder, in the login shell of the user under nice -n 10, one run at a time for the whole app, with a Stop button and a 10 minute timeout. A file:line line with no level word (go vet, ruff) is a warning; error is an error; a note is not a problem. A line whose file is not a file of the project stays in Output only. Default taken by the editor3 session for F097 on 2026-11-13.

### D161 - 2026-11-13 - A file path on the Board, in Artifacts and in Source Control has an Open in the editor action

F098: the ticket sheet, each evidence row, the evidence viewer, the Artifacts header and the Source Control diff header have an 'Open in the editor' button. A click on an evidence path still opens the quick viewer over the ticket, as before (evidence-check proves it). Source Control opens the file at the line of its first change. Default taken by the editor3 session on 2026-11-13.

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
