// ─────────────────────────────────────────── help

const HELP = {
  create: {
    usage: "factory create <directory> [--template basic|marketing] [--with <skill,...>] [--hosts <host,...>]",
    summary: "Create a new project from the basic or marketing template.",
    detail: "Defaults to basic. Marketing adds company setup and marketing skills to the shared board, memory, and host adapters. Open the new folder with your agent and use marketing-setup. No service account is required to create it. Refuses a non-empty directory. Claude Code is always wired. Codex, Cursor and OpenCode are wired only when their command is on the PATH, or init finds files of the host in the project. --hosts codex,cursor,opencode sets the list by hand, and .factory/config records it so a later update keeps it.",
  },
  uninstall: {
    usage: "factory uninstall [directory] [--force]",
    summary: "Remove the harness from a project, leaving the project's own files.",
    detail:
      "Deletes .factory/ (the board, memory.md and artifacts), the ./factory shim, the hook, the settings, the skills and subagents that came from the harness, and the .agents/skills link when the harness made it. A file the project wrote is left alone: an AGENTS.md or CLAUDE.md with your own content keeps everything except the lines the harness added. Refuses without --force and prints what it would remove. Follow with init to put a current harness back.",
  },
  init: {
    usage: "factory init [directory] [--template basic|marketing] [--with <skill,...>] [--hosts <host,...>] [--quarantine|--untrusted]",
    summary: "Add the harness to a repository that already exists.",
    detail:
      "Writes AGENTS.md, memory.md, .claude/skills/, .claude/agents/, tickets/, milestones/ and the CLI, links .agents/skills to ../.claude/skills so Codex lists the same skills, and runs scout to write .factory/scout.md. Without --quarantine, never overwrites and never removes a file the project already has; anything present is left alone and listed as skipped, and inherited AI instruction files are flagged with a warning. With --quarantine (or --untrusted), moves existing untrusted AI instruction files (CLAUDE.md, AGENTS.md, .cursorrules, .cursor/rules/*, .github/copilot-instructions.md, .windsurfrules, .clinerules) into .factory/inherited-ai/ before scaffolding clean AGENTS.md and CLAUDE.md. The only other exception is ./factory, which has to point at the CLI just installed, and it is reported. The .gitignore is the one file it adds to: the board's text has to be trackable for the Stop hook to commit it, so the rules that keep the scratch state, your logins and captured images out are appended and nothing else in the file is changed. It warns when a git hook cannot run: your own .githooks/pre-commit or a core.hooksPath that points elsewhere leaves the credentials guard off, and the hooks in .git/hooks stop running when core.hooksPath moves to .githooks. Follow it with the adopt skill to map existing decisions and todos into tickets.",
  },
  scout: {
    usage: "factory scout [directory] [--write|--no-write] [--ack] [--json]",
    summary: "Run fast, zero-LLM brownfield trust checks and write .factory/scout.md.",
    detail:
      "Scans the repository (skipping .git, node_modules, .factory, dist, build, .next, vendor, .venv, and binary files) for five trust signals: inherited AI instruction files and hooks not owned by this harness; suspicious justification comments in source files plus TODO/FIXME/HACK/XXX counts; ghost commit hashes in changelogs and docs verified against git; skipped or disabled tests; and real runnable truth sources (CI workflows, schemas/migrations, build/test manifests). Writes .factory/scout.md by default unless --no-write is passed. When .factory/scout.md has warnings and the board has 0 done tickets, factory next surfaces a brownfield trust banner until you run factory scout --ack or move the first ticket to done.",
  },
  update: {
    usage: "factory update [directory] [--dry-run] [--hosts <host,...>]",
    summary: "Refresh a project's vendored CLI and its harness skills from this harness.",
    detail:
      "--dry-run gives the same report with nothing written, so a person can see what the update would touch first. Rewrites .factory/cli.mjs and .factory/version so a project adopted before a command existed gets it, and rewrites every installed harness skill under .claude/skills/ that no longer matches the templates, so a skill fix reaches projects that already exist. The same ownership rule covers the hooks, the output styles, the subagents in .claude/agents/, settings.json and the agreement body: what matches a factory-shipped version is refreshed, hook registrations in settings.json are merged additively around the entries the project added, a hook file this version no longer ships is removed when it matches a shipped version and its settings entry is replaced by the new one, and anything the user edited is reported as kept-yours and never overwritten. A shim that lost its exec bit gets it back. It links .agents/skills to ../.claude/skills, because Codex reads skills only from .agents/skills; a folder or another link already at .agents/skills is the project's, stays, and is reported, and nothing else in .agents/ is touched. The .gitignore is covered by the same rule: ignore lines earlier templates shipped that hid the board's own text are withdrawn and the ones the harness needs are appended, but a rule the project wrote is never rewritten - so git is asked afterwards whether the board is still trackable, and any path it would still refuse is reported as a warning rather than passed off as success. It names what it refreshed. A skill the project wrote itself is left byte-identical, an optional skill turned off stays off, and nothing missing is installed. The agreement's skills region is rewritten to match. The board and memory.md are never touched. A project already on this CLI and these skills is told so and nothing is written. Run from a project's own .factory/cli.mjs there are no templates to refresh skills from, and it says so. Refuses outside a project. Refuses, with nothing written, a project whose .factory/version is higher than this harness: use a newer harness. Before a new version changes a project, it copies the harness files that it can replace to .factory/state/update-backup/, in place of the earlier backup, and deletes the older .factory/state/update-backup-* folders. Each factory command also deletes the scratch files in .factory/state/ of a session with no heartbeat for 7 days.",
  },
  report: {
    usage: 'factory report [--ticket <id>] [--metrics] "<what the user asked for>" "<bullet>" ["<bullet>"...]',
    summary: "Tell the user where their request stands, in a few plain bullets. Run it when a goal finishes.",
    detail:
      "Keeps the report at the top of .factory/progress.md and prints it back, so a person who was away reads the top and knows. Marks unreported entries in .factory/changes.json as reported and lists their behavior bullets under Done:. The agent must then put the same bullets in its reply: this output is a tool result, and the user never sees a tool result. The first argument is what the user asked for, in their words. Each further argument is one bullet: what works now and where it is live, what comes next, and what only the user can do, with what you tried. Pass --metrics to also include the tracked line count (Size:), board ids in product text, and Waste: summary. In cloud mode the report also goes out through .factory/state/outbox.jsonl.",
  },
  changes: {
    usage: "factory changes [--all] [--mark-reported] [--json]",
    summary: "Show the user-facing behavior feed: latest changes, current state, in progress / next, and open decisions.",
    detail:
      "Reads .factory/changes.json (auto-mirrored to .factory/changes.md whenever a task finishes via done). Prints four sections: Latest changes (unreported entries, or the last 10 with --all), Current state (Feature | Status | Where table), In progress / Next, and Needs your decision (open waits and questions without defaults). --mark-reported marks all entries in .factory/changes.json as reported.",
  },
  start: {
    usage: "factory start <id> [--slot <name>] [--take] [--as <name>]",
    summary: "Move a ticket to in-progress, optionally taking a parallel worker slot in the same call.",
    detail:
      "Shorthand for `factory ticket move <id> in-progress`. When --slot <name> is passed, also takes a machine-wide slot under that name so parallel workers avoid port and database collisions.",
  },
  done: {
    usage: 'factory done <id> ["<check>"...] [--behavior "<what changed>"] [--where "<where>"] [--status live|built|blocked] [--check "<cmd>"] [--evidence <path> [note]] [--free-slot <name>]',
    summary: "Record checks/evidence, move a ticket to done, log its user-facing change, and optionally free its slot.",
    detail:
      "Shorthand for `factory ticket done <id>`. Appends or updates the ticket in .factory/changes.json (and regenerates .factory/changes.md) with status inferred from --where (live when matching live or http(s)://, blocked when matching blocked, else built) unless --status is passed explicitly.",
  },
  memory: {
    usage: 'factory memory add "<title>" ["<text>"] [--type correction|preference|decision|rule|pointer] [--check-on <YYYY-MM-DD>] | supersede <id> "<title>" ["<text>"] [--type <type>] [--check-on <date>] | retire <id> "<why>" | show <id> | list | index',
    summary: "The decisions file with an index a session reads and entries it opens by id. add writes a decision; supersede replaces one; retire removes one that is no longer true.",
    detail:
      ".factory/memory.md has two parts. `## Index` is generated: one line per decision that is still true, `- D012 <date> - <title>`, and it is all a session reads at the start. `## Entries` holds each live decision in full under `### D012 - <date> - <title>`. An older `# Try it yourself` section at the end is never touched: its place is now .factory/verify.md. add appends an entry with the next id and today's date and rebuilds the index; it warns from 100 index lines and always writes: 120 lines is a target, not a refusal, because a file every session reads must stay short and a decision must never be lost. Two commands free a line. supersede adds a new decision on the same topic and marks the old one `Superseded by:`. retire marks a decision that is no longer true, and that nothing replaces, `Retired: <date> - <why>`. Either way the old entry leaves the index and moves, every word kept, to .factory/memory-archive.md, where show still finds it. Do not merge unrelated decisions into one entry to free a line: that hides them. show prints one entry, from either file. list prints the index. index rebuilds it from the entries. add refuses on a file in the shape before version 14 (dated bullets) and says how to convert it. add and supersede then list each open ticket (todo, in-progress, in-review, blocked) whose title or body has every main word of the new title, as whole words in the singular or the plural, without stop words such as no, not, the or remove. Check each one against the decision, and cancel or change the ones that it removes. With no match nothing more is printed. Save: a correction of the user (on the second time), a preference, a decision that the code does not show, a rule that a test proved, a pointer to outside information. Do not save: what the code or git records, release notes, one-time state, a single case (save the rule), a procedure with steps (that is a skill). --type says which kind of fact the line is: correction, preference, decision, rule or pointer. Without it the type is decision, and supersede keeps the type of the old line. The entry holds it as a first line `Type: <type>`, and the index line ends with `[<type>]` for each type other than decision. --check-on <YYYY-MM-DD> writes a first line `Check again on: <date>` for a fact that can go out of date. add and supersede warn when a live line has a similar title, name its id and still write: the titles share 2 main words or more, and 60% or more of the main words of the shorter title. show records the date of use in .factory/state/memory-use.json, which git does not track. list marks a line that is at or past its check date, and a line that no session opened for 30 days; a line that was never opened counts from its own date. The warning from 100 lines names at most 5 candidates to leave: the lines past their check date first, then the lines not opened for 30 days, the oldest first. The CLI only names them: a line leaves the index only through supersede or retire.",
  },
  brief: {
    usage: 'factory brief\nfactory brief set "<the request, one need for each line>" | --file <path> [--force]\nfactory brief add "<the user\'s words>"\nfactory brief outside',
    summary: "Keep the user's request as numbered lines, show which tickets serve each line, and list the tickets outside it.",
    detail:
      "set writes .factory/brief.md: one line R1, R2, ... for each line of the text, in the user's words. It refuses to replace a brief without --force, because tickets name its lines. brief prints each line with the count of tickets that serve it and how many of them are done, or no ticket. outside lists the open tickets that serve no line of the brief or say serves: outside, with a count: they wait for the user's yes, in one batch. Outside always means not yet agreed. add appends the next line, R<n>, after the user's yes, and prints its id: then point the ticket at it with ticket serves. brief warns when two lines have the same id. A ticket names its lines with ticket new --serves. A project with no brief sees none of this. Nothing refuses work.",
  },
  goal: {
    usage: 'factory goal done "<what you finished>" [--limit "<the user\'s words that end the goal here>"]\nfactory goal continue',
    summary: "Say this session's goal is finished. The stop hook then lets this session end; other sessions are untouched.",
    detail:
      "Writes .factory/state/goal-done-<session> and puts the summary at the top of .factory/progress.md with the session id. The stop decision allows a stop for that session while the marker stands, so an agent whose goal is done and whose board still holds another goal's work ends its turn without touching the user's pause. The next plain `factory next` by the same session clears the marker, because asking for work is the start of the next goal. The session id comes from FACTORY_SESSION, CODEX_SESSION_ID, CURSOR_CONVERSATION_ID or CLAUDE_CODE_SESSION_ID; with none set the marker is shared by every unnamed session, which is the OpenCode case today, and only a host that says its shell has no session id reads it. goal done is refused while a milestone of the goal still has work this session can build: the milestones it worked in, or every milestone with open work after `goal continue`. A milestone target that is not met counts as such work until it is met or waits on the user (factory help target). Work that waits on a person, is blocked, belongs to a person or is held by another session does not count. --limit closes the goal with such work open, when the user's own words end the goal before it: the words and the open tickets go into .factory/progress.md. Without those words from the user, build the open work. continue is what the user saying cont or continue means: it writes .factory/state/goal-all-<session> and clears the goal-done marker, and the next goal done that passes removes it. When .factory/plans/ has no session-review-<today>.md, goal done prints one more line, and --json returns it as review: run the session review first (factory help session, and the session-review skill). It is a hint and refuses nothing.",
  },
  verify: {
    usage: 'factory verify run [--heavy] [--remote] [--scope repository|<paths>] [--label <name>] ["<command>"...]\nfactory verify ids',
    summary: "Run the named checks and write the receipt that proves them. A passing repository receipt is the anchor the push reminder trusts.",
    detail:
      "verify run executes each command in the project root through the shell, in order, under caffeinate -i on macOS so the Mac stays awake, and records its exit code, its duration and the last lines of its output. The receipt at .factory/artifacts/verify-<label>.json carries scope (repository, or the paths given with --scope), result (pass or fail), the full revision of HEAD, worktree (clean, or a SHA-256 of the uncommitted changes measured before the checks ran), the environment, startedAt, durationMs and the checks, with attestation: executed. A check that exits non-zero makes the result fail and the command exits 1; the receipt is still written so the failure is on record. Only a committed passing receipt with scope repository moves the verification anchor that verify-reminder.mjs uses to say what changed since the last verification, and only for commits that descend from its revision. A scoped receipt is evidence for its paths and nothing more. --label names the file; without it the file is named by the date and time. --heavy marks a full build, a full test suite or an end-to-end run: it takes a heavy lock first, so a limited number of heavy checks run at one time on this machine. `heavy: N` in .factory/config sets that number, 1 by default; the environment variable FACTORY_HEAVY overrides it on one machine, because the config file goes to every machine through git. The first lock is the file /tmp/factory-heavy-<uid>.lock (on Windows, factory-heavy.lock in the temp folder of the user), and lock N is /tmp/factory-heavy-<uid>-N.lock. They are shared by every project and every session of the user on the machine, whatever TMPDIR says. A value that is not a whole number of 1 or more stops with error bad-config. The environment variable FACTORY_HEAVY_LOCK_FILE names another first lock file; tests use it to get locks of their own. A process that cannot write the lock stops with error heavy-lock. A second caller waits until the first one ends, then runs. A heavy check that a heavy check started, such as target run inside a test suite, does not wait for its parent. A lock whose holder process is dead is freed, and a process removes the lock only while it still owns it. The receipt carries heavy (true or false) and lockWaitMs, the milliseconds it waited for the lock. Without --heavy, verify run never waits. This is the one place the CLI runs a check: ticket checks records what you report, verify run records what it saw exit 0. verify ids reads README* at the root, docs/ and each path in the `product-text:` line of .factory/config (comma-separated), and prints file:line and id for each id of this board - a ticket or a decision - that it finds. Milestone ids are not reported, because M1 is also a common name. A product-text path that does not exist, or that leaves the project, is named in one line and is not read. An id that is not on the board, such as a key name F16, is not reported. It exits 0 with nothing found and 1 with a finding. It writes no receipt, and nothing refuses work for a finding. --remote marks a remote check (for example AWS CodeBuild, staging or CI): it skips the local heavy lock and records remote: true in the receipt. When .factory/config sets checks: remote, verify run refuses local checks without --remote (exit 2, remote-checks-only) and runs the configured remote-check: <cmd> automatically when called with no command arguments.",
  },
  target: {
    usage: 'factory target run <milestone>\nfactory target show [milestone]\nfactory target reset <milestone> ["<the user\'s answer>"]',
    summary: "Climb toward a measured target: run the milestone's score command, store the score, and say when to stop.",
    detail:
      "A milestone carries a target in its frontmatter: a `target:` line, then indented lines `command: <score command>`, `threshold: <number>`, and optional `direction: up|down` (default up), `plateau: <runs>` (default 5) and `cap: <runs>` (default none). The user agrees each value; the CLI judges nothing. run executes the command in the project root through the shell, under caffeinate -i on macOS, and reads the last stdout line that is JSON like {\"score\": 0.7, \"cases\": {\"inward-heelflip\": true, \"grind\": 0.8}}. A case is a pass-fail boolean or a number, and a number passes when it meets the threshold. A run is a heavy check: it waits for the heavy lock first, the same lock as verify run --heavy (factory help verify). It appends one line to .factory/targets/<milestone>.jsonl with the time, the full revision of HEAD, dirty (uncommitted changes outside .factory/), the score, the cases, a SHA-256 of the command, threshold and direction, and lockWaitMs, the milliseconds it waited for the lock. The ledger is tracked in git like the board. A command that fails or prints no score line records nothing and exits 1. A case that passed in an earlier run and fails now is a regression: the run is recorded and named, it exits 1, it never becomes the best run, and it stops the climb, also when the target was met before. The climb stops by itself and becomes a question for the user, with a default: at a regression, at the run cap, after `plateau` runs with no new best score, and when the command, threshold or direction changed after the first run (target changed). A stopped target runs nothing and exits 1; next lists the question under waiting, the stop hook lets the turn end, and in cloud mode the question goes out once through .factory/state/outbox.jsonl. Raising plateau or cap does not change the target; it clears a plateau or cap stop. reset starts a new climb on the current block - only on the user's answer - and the runs before it stay in the ledger. While a target is not met and not stopped and no ticket is buildable, next returns action 'climb' and the stop hook pushes once per new run; goal done is refused until the target is met or waits on the user. show prints each target's runs, best score and state; --json returns targets. The score command can also print a bare number as its last scored line, for example `./factory size --number` for a shrink goal with direction down.",
  },
  pause: {
    usage: "factory pause",
    summary: "Quiet the keep-going nudge until the session that set it, a shell with no session id or `goal continue` lifts it. Run it when the user says stop, and only then.",
    detail:
      "Writes .factory/state/hook-pause, which the Stop hook honors before it looks at the board. The user's stop outranks the loop, and this is how a session says so on disk. The pause is global - every session's hook goes quiet - so the file records which session set it, and the `factory next` that lifts it says who paused. It is never the answer to a push: a finished goal is `factory goal done`, a real human dependency is `factory ticket wait`. A plain `factory next` lifts the pause only when it comes from the session that set it or from a shell with no session id; `factory goal continue` from any session also lifts it. A plain next from another session leaves the pause in place.",
  },
  next: {
    usage: "factory next [--as <owner>] [--session <id>] [--shared] [--peek] [--json]",
    summary: "Return the next unblocked ticket, or say what to do instead. Lifts a pause only from the session that set it or a shell with no session id; --peek only reads.",
    detail:
      "Scans the ticket folders every call; there is no plan file. A plain next first puts the in-progress tickets of a session with no sign of life for 3 days back in todo, with their waits, and names them on stderr; --peek moves nothing. Waits with the same words show as one line: 1 answer frees N tickets. Unfinished work (in-progress, in-review) comes before new work, then the id compared as text, so B and C tickets come before F tickets. action is 'implement' (work to do), 'plan' (no open work, read the hint), 'climb' (no ticket is buildable and a milestone target is not met: make one change, then factory target run) or 'stop' (open work exists but every path is blocked, or a stopped target waits on the user). Four kinds of ticket are never handed out: cancelled work, work in blocked/ (it needs a change nobody here can make), a ticket with waiting-on set, and a ticket whose owner is a person rather than the agent - each is named in the stop reason instead of counted. --as <owner> says who is asking, so a session that claimed a ticket under its own name gets that ticket back while every other session still walks past it. --session <id> says which agent session is asking: an in-progress or in-review ticket whose `session:` field names a different session is held elsewhere - listed under heldElsewhere, never handed out, still counted by its milestone - and ready work is returned instead. The stop hook passes its own session id here. A plain next with a session id holds the ticket it hands out: for 30 minutes, another session that asks gets the next free ticket, or a stop that names the holder. A move ends that hold or turns it into the hold of the move. implement also carries alsoReady, the other free todo tickets of the goal, and parallel, the line that says to start an agent with a slot for each one that touches other files. When a ticket of the board has a `touches:` line, each alsoReady ticket, and a todo ticket handed out, carries mark: free (no path overlaps an in-progress or in-review ticket with a touches line, or the ticket handed out), overlaps (with the ids) or unknown (no touches line), and free tickets come first. Two tickets overlap when a path of one is equal to, or inside, a path of the other. A mark refuses nothing. Without --session, unfinished work comes first as before. Plain next from the session that set a pause, or from a shell with no session id, lifts the pause - asking for work is the declaration that the loop is back on, and the payload says resumed: true when it did. A plain next from another session leaves the pause in place; `goal continue` from any session lifts it. Plain next also records what it handed out in .factory/state/last-next, so the same item handed out three times without moving is flagged as stalled (reported, never enforced). --peek does neither: it answers without touching the pause or the record. It also warns about the shape of what it hands out: a ticket more than three others wait on, a ticket carrying more than seven acceptance checks, a milestone that is one long serial chain. Warnings, never refusals. Two reminders ride along. When the ticket's milestone has no done ticket and its `Runs end to end:` line is empty, the hint asks for the smallest end-to-end slice first, and the payload carries firstSlice; a milestone file with no such line brings no hint. When a milestone is complete and the project root has no README of its own, each result carries readme: a reminder to write a product README. The CLI reports board state and hands back an instruction; it never inspects your code or guesses about your project. A ticket that a usage limit freed (factory session limited) comes with its hand-off note as handoff. While the asking session has an open question (factory ask), next hands out only free work in the goal of that session and lists the questions as questions; a question with --blocks-goal leaves nothing to hand out, and stop lists it under waiting with kind question. --shared also counts the questions asked with no session id. implement carries ready, the number of free todo tickets. Every result carries a hint with the exact next command. When .factory/brief.md exists, next says once to each session, for each new list, which open tickets are outside the brief (outsideBrief): they wait for the user's yes. Tickets that serve a brief line come first, and an outside ticket is never in alsoReady. When only outside work is left, action is 'ask': ask the user with ticket wait, and after the user's yes use brief add and ticket serves. In mode: cloud the hint is the ticket wait alone. When a milestone is complete, a plain next proposes the new-user pass of the verify skill one time, as newUserPass. It creates nothing.",
  },
  ask: {
    usage: 'factory ask "<question>" --context "<what the work is>" --tried "<what you tried>" --needs money|access|no-undo|people|direction|look|limit|other [--why "<why none of the 7 fits>"] (--yes "<what occurs on yes>" | --option "<label> - <detail>"...) [--recommend <label|yes|no>] [--blocker "<name>"] [--default "<what you do>" [--undo "<how to reverse it>"]] [--blocks-goal] | --list | --unpark <n> | --recheck <n> "<what you checked>" | --answer <n> "<answer>" | --clear [<n>] | --decided | --seen <n|all> | --reversed <n> "<what the user said>" | --told <Qn,...>',
    summary: "Record a question that belongs to no ticket, so the work goes on and the stop hook knows.",
    detail:
      "The gate (F126): ask and ticket wait record a question only with --needs <reason>, one of 7 reasons: money (a paid run, a larger budget or a new paid service), access (a token, an account or a login that only the user can get), no-undo (a deletion of data, a change of a live app, or a message to people outside), people (a step that needs another person, for example IT or security), direction (what to build, and for whom), look (a choice between designs) and limit (a stated limit or rule that you want to bend). With no reason, or a word that is not one of them, the command records nothing, exits 2 with the error code needs-reason, prints the 7 reasons and says: if none fits, do not ask. Decide yourself, record the decision with factory memory add, and continue. Check with your own tools first what you can check. The question records its reason as needs. --option \"<label> - <detail>\" gives the card on the question page an option; give 0 to 4. The default of a question is the safe path: for money, no-undo and limit, a --default that names production, deleted data, money, secrets, a push, a message to people or a stated limit is refused with the error code unsafe-default, unless it says the word in the negative (\"I do not deploy\"). A question with a reason and a default takes its default after 3 days with no answer (question-default-after: 3d in .factory/config, off turns it off): status, next and the stop hook move it to the decided list with the reason \"no answer in 3 days\". A question with no default never does. factory questions puts each open question with a reason on one page (factory help questions). A question recorded before the gate has no reason: it stays open and readable, and status lists it under old questions, no reason. A plan that waits for approval or a product choice belongs to no ticket. ask records it in .factory/state/questions.json as Q<n>, tied to the session that asks. When other work is free, ask and ticket wait print a `free work now:` line with the ticket to start, so the session does not stop for the question. From the third open question of a session, ask prints a plan line: do all work that needs no answer first, then show the questions on one page with factory questions --open, not as a list in the chat. A question on one ticket is a ticket wait, not an ask. A question without --blocks-goal blocks no work, as a ticket wait does (F126): next hands out each free ticket, and the stop hook pushes it as any other work. A question never permits a stop while free work is on the board. --blocks-goal says that the goal itself waits on the answer, for example a plan approval: then nothing in the goal is free, next returns stop, and the stop hook lets the session stop. That hold ends when the user says continue (goal continue) or when the session moves a ticket to in-review or done; the question stays open. A question with a default, from --default or from `default:` in its text, holds no work and stops nothing: next does not list it, --blocks-goal has no effect on it. A question with the same text as an open one is not recorded again. When nothing in the goal is free, the stop hook shows the question in its wait line. It also sends one system notification for each new batch of questions: osascript on macOS, notify-send on Linux. `notify: off` in .factory/config turns it off. When the long limit of question-default-after takes the default of a question with a reason, next, status, ask --decided and the stop hook say it in its own words (message): for money, no-undo and limit, no answer means no (outcome: no), and for the other reasons the default stands (outcome: default). Its ticket goes to the user (owner: user), and a move of it to in-progress by a session prints a warning that names the question. Each decision is told one time: plain next and --told <items> (the stop hook) mark it. --list shows every open question. --answer <n> records the user's answer and closes the question. --clear closes the open questions of this session, or question <n>. Without --tried, ask warns and still records the question. --context says what the work is, in one line: the user reads the question cold. It stays with the question, and ask --list, status, next and the wait line of the stop hook show it after the question. ask warns, and still records the question, when there is no --context, and when the question has no default and no --blocks-goal: a check-in says what the work is, what is asked, and what occurs with no answer. In cloud mode the question also goes out through .factory/state/outbox.jsonl. status lists each open question under waiting on the user. --undo \"<how to reverse it>\" marks a choice that the agent can reverse later: a layout, a name, an order, a library that is easy to swap. Without the mark, a question waits with no time limit. The mark needs a default: without one, ask refuses it. When a marked question has no answer after the time limit, the CLI records the default as the answer, with the time and the note `decided without you`. `default-after: 30` in .factory/config sets the limit in minutes; 0 or off turns it off; with no key the limit is 30. No daemon runs: next, status, ask --list and ask --decided take each default that is due, and the stop hook does it through next --peek. The answered event in .factory/state/attention.jsonl has usedDefault: true and byTimeLimit: true, and its time is the end of the limit. Then next and the stop hook tell the session that asked: the default was taken after 30 minutes: <default>. To reverse: <undo text>. ask refuses the mark when the question, its default or the undo text names production or a deploy, deleted or overwritten data, money or a paid plan, secrets, credentials or access, a push or a publish to the outside, a message or an email to people, or a stated limit, budget or rule. The refusal names the word that matched: ask without --undo. The word list is a guard against a careless mark, not a proof: a choice that you cannot undo never gets the mark, whatever its words. --decided lists each decision taken without the user, the newest first: the question, its context, the default, when, how to reverse it, and whether the user saw it. --seen <n> records that the user saw decision n, and --seen all marks each one. --reversed <n> \"<what the user said>\" records that the user reversed decision n and prints its undo text: do the undo, then do what the user said. It re-opens nothing.",
  },
  questions: {
    usage: "factory questions [--open [--port <n>] [--no-open]] | --apply [<review file>]",
    summary: "Put each open question with a reason on one page of cards, show it in the review page, and send each answer back to its ticket.",
    detail:
      "Writes .factory/plans/questions.md: a title, the line \"N questions wait for you\", then one :::question block for each open ticket wait and ask that has a reason (--needs). The topic of a card is the ticket title in plain words with no ticket id, or the first 6 words of a question with no ticket. Then the question, its context, \"Tried: ...\", \"With no answer: <default>\", the choices (Yes, No and Not yet of --yes, or the options of --option, and Not yet for a card with a ticket), and Recommended: the choice of --recommend. A card on disk with no real choices shows the line \"This card is old and has no choices from the agent. Type your answer in Other.\" and the choices No - <the default, or it does not occur> and Not yet, with no mark. --json lists such cards under noChoices, each with the command that gives it real choices, and the stop hook gives one push to write them. The review page has its own field for free text. The map from each card to its wait (cards: [{ n, item, header }]), the page path (page) and the ready mark (ready, readyAt) are in .factory/state/questions.json. The stop hook sets the ready mark when no work that needs no answer is left. --open writes the page, shows it with the same engine as factory review, and waits for the user. When the user sends, it applies the answers. --apply [<file>] applies a review file with no page, by default .factory/plans/questions.review.json. To apply an answer: the card of the feedback is found by its number on a page that was written (.factory/state/questions.json keeps the last 20 pages), with the same topic and question. When two such pages have two tickets at that number, or the card is closed, the answer is dropped and the output says why. --open applies only against the page that it showed. The card numbers are the numbers of the review tool: the CLI finds the question blocks with its rules (backtick fences, display math, HTML blocks, directives at any indent; ~~~ is plain text). Yes, No and Not yet apply only for the exact text of the button; each other text is the user's own words: the wait closes, user-words: goes on the ticket, and next tells the agent one time to do only what the words clearly allow (for money, no-undo and limit the words approve nothing). A Note: line goes with the answer to the ticket, its Answers part and changes. A group answer applies only to the members that still wait on the question and blocker that they had on the page. The answer goes on its ticket (answer:, answered: and a line in its Answers part) or on its question record (answer, answeredAt), the wait closes, and the changes feed gets the entry \"Answer for <item>: <answer>\", so a working agent reads it in factory changes. The ready mark is cleared. A card with no answer stays open. A wait recorded before the gate has no reason: it is not on the page, and the output names it as an old question. --json returns open, page, ready, readyAt, cards and legacy; after answers, applied, skipped and open. Under the page title is the text of the section \"## About this project\" of .factory/project.md, at most 600 characters, cut at a sentence end; with no such section there is no text. A plan that waits for review (.factory/state/review.json names it, its process lives, and it has no review file yet) is first on the page: the heading \"Plan to review: <title>\", the plan text as it is, then the heading \"Questions from the build\" and the cards. The card numbers then start after the questions of the plan, and the lines of the plan part are in .factory/state/questions.json (planPart). --open opens the page when a plan waits and no card does. On apply, the answers of the plan questions and the notes on the lines of the plan (and notes with no line) go to the review file of the plan, with the question and line numbers of the plan file, so the factory review that waits ends and its agent reads them; with no answer and no note there, no plan review file is written. --json returns plan: null or { title, file, questions }; after answers, plan: null or { file, title, reviewFile, written, why }.",
  },
  status: {
    usage: "factory status [--json]",
    summary: "Show in one look what runs, what is left and what needs the user. It writes only the defaults that the time limit took.",
    detail:
      "Prints the in-progress tickets with the session building each one and when that session last ran a factory command, the open ticket count for each milestone that still has open tickets, and every waiting-on question: each ticket wait with its tried text, and each target that stopped and waits on the user (kind target). It gives no time estimate. It also lists the sessions at a usage limit, with the reset time when known. Last, it shows what slows the work, as numbers only: the time waited for the heavy lock (all verify receipts and target runs), the total check time and the slowest check of the receipts in .factory/artifacts/verify-*.json, each check command that went red with how often, the open waits on the user, the usage-limit stops, and the state of each target: met, climbing, plateau, cap, changed, regression or invalid. --json returns the same data: inProgress, milestones, waiting, limited and blockers (receipts, lockWaitMs, checkMs, slowest or null, red, waiting, limited, targets). When .factory/brief.md exists, it also prints how many open tickets are outside the brief and which brief lines have no ticket. The block `attention, last 7 days:` shows what the questions cost the user: the minutes that agents were blocked on the user, the median time to an answer, the number of questions with the number answered, and the share answered with the default. These are work facts, not an estimate. They come from .factory/state/attention.jsonl: ask, ticket wait and review each add one line when a question is asked and one line when it is answered. The file is local state and git ignores it. Blocked minutes are the minutes with 1 or more open waits; an ask with a default holds no work and adds none. A plan review counts each answered question of its feedback, or 1 question when the feedback has none. An answer is the default when it has the same words as the recorded default, or is the word `default`, or, in a plan review, when its answer line ends with `(your recommendation)`. A ticket wait has an answer only with `ticket wait <id> --clear \"<the answer>\"`; without it, the wait counts for the time and not for the share. The block also lists each topic where the last 3 answers were the default and the last one is in the 7 days. The topic of a plan question is its title before the first colon; the topic of each other question is its first 3 words. The list only proposes a standing decision: it changes nothing. With no record in the 7 days, the block is one line. --json returns the same numbers as attention (days, questions, answered, blockedMinutes, medianAnswerMinutes or null, defaultAnswers, comparedAnswers, defaultShare from 0 to 1 or null, defaultTopics). A wait that the time limit ended (ask --undo, ticket wait --undo) counts its minutes as blocked time, and counts as a question, but not as an answer, not for the median time to an answer and not for the default share: the user gave no answer. First, status takes the default of each marked question that is past the time limit. The block `decided without you:` then shows the number of such decisions, how many the user did not see, and the newest 3, each with how to reverse it. --json returns each one as decided, the newest first: [{ item, n, ticket or null, session or null, question, context or null, default, undo, asked, decidedAt, minutes, reason or null, seen, seenAt or null, reversed: null or { at, said } }]. reason is \"no answer in 3 days\" when the long limit of a question with a reason took the default (question-default-after: in .factory/config). The line `N questions on the question page: factory questions --open` counts the open questions with a reason, and the block `old questions, no reason:` lists the waits recorded before the gate. --json returns questions: { open, page, ready, readyAt, topics, legacy, plan }, where plan is null or the plan that waits for review and shows first on the question page ({ title, file, questions }), and each waiting entry has needs and options when it has them, and legacy: true when it has no reason.",
  },
  size: {
    usage: "factory size [--number] [--json]\nfactory size --waste\nfactory size --clean [--yes]",
    summary: "Count the tracked lines of the product, and list the waste around it.",
    detail:
      "Counts the lines of the files that git tracks, less the harness files (.factory/, .claude/, AGENTS.md, CLAUDE.md, the factory shim and the host hook folders), lock files and binary files. The first factory next of a goal records the commit it started on, and goal done clears it. --number prints the line count alone, so a milestone target can use `./factory size --number` as its score command with direction down. A `size: <command>` line in .factory/config names a command of the project: each `name: number` line of its output shows here and in the report. It runs for 30 s at most. A command that passes its limit or exits with an error shows that in one line, with the exit code and the first line of its error output, and its numbers are not shown. The CLI does not judge any of these numbers. --waste is read-only and prints one list for each kind of waste, with a count and a size: tracked files that .gitignore excludes; proof files under .factory/artifacts/ older than 30 days that no ticket, milestone or memory entry names (a verify receipt is never one); exact copies of tracked files; tracked files over 1,500 lines; tracked binary files over 1 MB; old update backups and the scratch of dead sessions; a root README that is still the harness template. A `waste: <command>` line in .factory/config names a command of the project, such as knip or vulture: its output lines show under project checks, with the same 30 s limit and failure line as size. A proof file is linked when a ticket, a milestone, the memory file, the memory archive or a file under .factory/plans/ names the file or a folder above it inside .factory/artifacts/; a tracked old proof is listed with the note to remove it with git. --clean prints a first line with the count and the size, then each path: the update backups, the dead scratch, and the old proof files that git does not track. Without --yes it removes nothing; --yes removes them. It never removes a tracked file and never untracks one: a file added with git add -f can be intended. Everything else stays a list. A path outside .factory/state/ or .factory/artifacts/, or under a symbolic link, is never removed. --dry-run with --yes still removes nothing. The report has one Waste line when the count is above 0. A plain next says it one time for each goal, and proposes one clean-up ticket when a milestone is complete. It judges nothing and always exits 0.",
  },
  slot: {
    usage: "factory slot take [--as <name>] [--session <id>] | free [--as <name>] | list",
    summary: "A number for each agent that runs side by side, so their ports and names do not collide.",
    detail:
      "take gives the session a slot: the lowest whole number from 1 that no live agent of the user on this machine holds, across every project. --as names one agent under the session, for an orchestrator that briefs several agents: each name gets its own slot. Without --as the name is main. Asked again by the same session and name, take returns the same slot. The project turns the number into its ports, stack name and database name, for example web = 3000 + slot * 10, with the rule written once in .factory/project.md, and the orchestrator puts the number into each agent's brief. A slot is live while its session has a heartbeat younger than 30 minutes in its project; after that, take gives the number to the next caller. free gives the slot back at the end of the work. list prints each slot with its project, session, name and state. The slots are files under /tmp/factory-slots-<uid>/, whatever TMPDIR says; FACTORY_SLOT_DIR names another folder, for tests. take needs a session id: the host's own, FACTORY_SESSION or --session. The parallel-agents skill has the rules for agents that run side by side.",
  },
  session: {
    usage: 'factory session limited [--session <id>] [--until <time>] [--note "<text>"]\nfactory session review [--session <id>] [--transcript <path>]... [--host claude] [--since <time> | --all]',
    summary: "Hand on the work of a session that hit its usage limit, or print the facts of a session for the review at the end of a goal.",
    detail:
      "limited frees each in-progress and in-review ticket of the session at once - no 30-minute wait - and writes a `## Hand-off` section into each: the time, the reset time, the note and the changed files from git status. The session is the one running the command, or --session. --until is the reset time, as an ISO time or epoch seconds. next gives a freed ticket to another session with its hand-off note, and that session takes it with ticket move <id> in-progress. When the limited session asks for work again, a ticket another session took is held there, so it gets other free work. The host hooks run this command: Claude Code's StopFailure hook on rate_limit and the Codex Stop hook. status lists the sessions at a usage limit. review reads the transcript of the session and prints the facts for the review at the end of a goal; the session-review skill says how to use them. It uses no model and opens no network connection: the transcript stays on this machine. It reads Claude Code transcripts only: <config>/projects/<the folder, each sign other than a letter or a digit as a dash>/<session id>.jsonl, where <config> is CLAUDE_CONFIG_DIR or ~/.claude. For Codex, Cursor, OpenCode and pi the harness does not know the place or the format of a transcript, so review refuses for them. --transcript names the file, and can be given more than one time. The goal starts at the first user message after the last goal done that the user answered; --since <ISO time> sets the start, and --all reads the whole transcript. The digest has: the user's messages with their times (not tool results, reminders, hook text or task notifications, and not the lines of a helper agent); possible corrections, a user message after an agent reply with the word no, not, why, still, again, i said, i want, don't, stop, wrong or instead, or with most main words of an earlier message, which the agent judges; each stop where the agent waited 2 minutes or more for the user, with the wait and the last text of the agent; the questions of .factory/state/attention.jsonl that were asked in the goal, with the wait and the answer; the failed tool calls, grouped by command, with a count; the factory commands and how often; the memory lines added, retired and opened, from the transcript and .factory/state/memory-use.json, the index size and its target; the tickets done in the goal with the behavior and the place that done recorded, and their screenshots from the evidence; the commits of the goal, the changed lines by top folder with the work not committed yet, and the changed screen files (tsx, jsx, vue, svelte, css, scss, sass, less, html); and externalContent, true when the session called WebFetch, WebSearch, an MCP tool or a web helper agent, with a count: text from outside can carry planted instructions. Each quoted text is cut to 300 characters, each list has a limit, and omitted says how many items each list left out. --json returns the same data.",
  },
  ticket: {
    usage: 'factory ticket new "<title>" [--type feature|bug|chore] [--milestone <id>] [--blocked-by <ids>] [--owner <who>] [--serves <R1,R2|outside>] [--touches <path,path>]\nfactory ticket move <id> <' + ALL_STATUSES.join("|") + '> [--take] [--as <name>]\nfactory ticket done <id> "<command>"... [--take] [--as <name>]\nfactory ticket release <id> [--take] [--as <name>]\nfactory ticket own <id> <owner> | --clear\nfactory ticket wait <id> "<what you need from the user> - default: <what you do>" [--context "<what the work is>"] [--tried "<what you tried>"] [--to requester|admin] --needs money|access|no-undo|people|direction|look|limit|other [--why "<why none of the 7 fits>"] (--yes "<what occurs on yes>" | --option "<label> - <detail>"...) [--recommend <label|yes|no>] [--blocker "<name>"] [--default "<what you do>"] [--undo "<how to reverse the default>"] | --clear ["<the answer>"]\nfactory ticket unpark <id>\nfactory ticket recheck <id> "<what you checked>"\nfactory ticket block <id> <blocker-ids...> | --clear\nfactory ticket serves <id> <R1,R2|outside>\nfactory ticket touches <id> <path,path>\nfactory ticket list [--status <s>] [--milestone <id>] [--owner <who>]\nfactory ticket show <id>\nfactory ticket checks <id> [--receipt <json-file>] "<command>"...\nfactory ticket evidence <id> <path> ["<what it shows>"]',
    summary: "Create, list, show, move, close, release, own, and record checks and evidence on tickets.",
    detail:
      "Status is the folder, so a ticket file has no status field. The four flow folders are todo, in-progress, in-review and done. Two more sit off the flow and next never returns either: cancelled/ is work no longer wanted - the ticket stays on the board and stays searchable, because deleting the file destroys the record of deciding to drop it - and blocked/ is work whose progress needs a real external change. A cancelled ticket never reaches done/, so anything still naming it in blocked-by is stuck; cancelling says so and names the tickets to clear. Ids are F/B/C plus three digits, allocated as highest+1. Everything resolves by id, so renaming the slug is safe. Moving is a file move and never edits the contents, except that it clears waiting-on: the move is the proof that whatever the ticket waited for arrived. own records which person holds a ticket. It defaults to `agent`, and any other value is a person: next skips it for everyone, `next --as <that name>` still returns it to whoever claimed it, and `own <id> --clear` hands it back. A person's ticket never blocks a milestone. A session is different: a move to in-progress records the session running the command in the ticket's `session:` field (FACTORY_SESSION, or CLAUDE_CODE_SESSION_ID under Claude Code), a move to todo clears it, and it never changes what a milestone requires. A ticket is held by a live session: the session of an in-progress or in-review ticket, or the session that a plain next handed it to in the last 30 minutes. A session is live while it has a heartbeat younger than 30 minutes. Each move, done and release of a ticket that another live session holds exits 2, names the holder and points to next. --take does it on purpose: the taker holds the ticket now, and the old holder reads a warning at its next command. A child agent whose environment also names its parent's session id (a Codex child inside a Claude session) moves its parent's tickets, and the parent's id stays on them. --as <name> names a person or the app as the caller, and the name holds a ticket like a session. A command with no session id and no --as is a person at a terminal: the move goes through and the holder hears it. release gives a held ticket back: it stays in its folder with no session, and the next session that asks gets it. done records the checks it names, as checks does, and moves the ticket to done with the warnings of a move to done; the separate commands still work. Claims and heartbeats live in the git folder that every worktree of the repository shares (git rev-parse --git-common-dir, under factory/), so a ticket held in one worktree is held in all of them; a project with no git keeps them in .factory/state. wait records what a ticket needs from a person - a credential, an account, a product decision - so next skips it. It needs --needs <reason>, as ask does (factory help ask): with no reason from the 7, it records nothing. --default \"<what you do>\" is the same as \" - default: <what you do>\" in the text. --option \"<label> - <detail>\" gives its card an option on the question page (factory help questions). Each wait records its start in `waiting-since:`, and `needs:` and `options:` in the ticket. A wait blocks only its own ticket: next still hands out each other free ticket and the stop hook counts the stop as legitimate; announcing it in a message instead is what the hook refuses. A wait names the default the agent takes if the user does not answer. An order, a priority or a reversible choice is not a wait: take a default, record it with `factory memory add`, and keep building. --tried records, in the ticket's `tried:` field, what the agent tried with its own tools before the step went to the user; status and next show it with the question, and it leaves with the wait. --context records, in the ticket's `context:` field, what the work is, in one line: the user reads the question cold. status, next, report and the wait line of the stop hook show it after the question, and it leaves with the wait. wait warns when the same text already waits on another ticket, when the text names no `- default: <what you do>`, when there is no --context and when there is no --tried, and it always records the wait. `wait <id> --clear \"<the answer>\"` records what the user answered, for the attention numbers of status. --undo \"<how to reverse the default>\" marks a wait whose default the agent can reverse, as on ask (factory help ask): after the time limit of `default-after:` the CLI clears the wait, takes the default as the answer and records the decision as Q<n> in the list of ask --decided. The ticket keeps the mark in its `undo:` and `waiting-since:` fields. A move that clears a wait prints the question it cleared. In cloud mode (.factory/config says `mode: cloud`) wait also sends the question out through .factory/state/outbox.jsonl: --to says who answers it, and without --to a question about access, credentials, permissions, tokens, environments or deploys goes to the admin and anything else to the requester. block sets ordering on a ticket that already exists, because an order written as prose in the body binds nobody and next never reads it. new warns about shape - a blocker more than three tickets now wait on, a milestone that has become one serial chain - and warns only. checks --receipt accepts caller-reported JSON with command, environment, full revision, worktree (clean or SHA-256), scope array, exitCode 0, startedAt and durationMs. It does not execute commands or grant proof reuse. Legacy checks writes a dated green line into the ticket's `## Checks` section, and every move rewrites its `## Commits` section from the commits whose message names the id - both live in the ticket because a transcript does not survive a compaction. evidence adds a file that proves the ticket - a verify report, a screenshot, a log - to its `## Evidence` section as `- <date> <path> - <what it shows>`, marked `(local only)` when git ignores the file; it refuses a path that does not exist and never lists a path twice. A move to in-review or done links, by itself, every file under .factory/artifacts/ whose name carries the ticket id as a whole word (verify-F003.md, F003-reset-form.png) and says what it linked. A move to done warns, and still moves, when a Done-when line names an environment (a url, live, staging, production, dev) and the ticket links no evidence: exit code 0 proves the command, and one real run on that environment proves the feature. show --json returns the section as evidence: [{ date, path, note, local }], and its status field is the folder of the ticket, not ok. evidence refuses a path outside the project. --serves names the lines of .factory/brief.md that the ticket serves, for example --serves R1,R3, or --serves outside. A line that is not in the brief is an error. In a project with a brief, new writes a `serves:` line in each ticket. serves sets that line on a ticket that exists, for example after the user says yes to work outside the brief. --touches names the folders and files that the ticket changes, relative to the project root, in a `touches:` line; touches sets that line on a ticket that exists. A path that leaves the project root is an error; a path that does not exist yet is fine. It refuses no work.",
  },
  agent: {
    usage: 'factory agent start <name> --ticket <id> --brief "<what it was asked to do>" [--kind <kind>]\nfactory agent done <name>\nfactory agent list [--all]',
    summary: "Record a spawned agent's brief on disk, so a lost context can respawn it.",
    detail:
      "A brief written only in the orchestrator's transcript dies with the transcript, and the working agreement says to respawn a stalled agent with the same brief. start writes .factory/agents/<name>.md with the brief, the ticket and the start time; done stamps it finished and leaves the file; list names the agents still in flight. The folder is tracked in git, unlike .factory/state/, because a brief has to survive both a compaction and a delete.",
  },
  milestone: {
    usage: 'factory milestone new "<title>"\nfactory milestone list\nfactory milestone show <id>\nfactory milestone requires <id> <ticket-ids...> | --clear\nfactory milestone evidence <id> <path> ["<what it shows>"]\nfactory milestone fold <id>',
    summary: "Create, list, show, and fold milestones, name the tickets one will not ship without, and record its evidence.",
    detail:
      "Milestones carry no dates and no estimates. Tickets reference one by id. new scaffolds the file and hands back the path: its Goal and 'Ships when' list are written then, before any ticket, because a title alone is not a milestone. The scaffold has a `Runs end to end:` line for the command or the url of the first path that runs. requires names the milestone's required outcomes in its `requires:` frontmatter, and those tickets alone decide whether it is complete - everything else in the milestone is welcome and not load-bearing. With requires empty, every ticket in the milestone decides, less the ones nothing here can move: cancelled work and work a person owns. That is the whole point of the field. Completion used to mean 'no ticket of mine is outside done/', which one cancelled or handed-over ticket made permanently unreachable, so the signal that says 'this is the natural place to verify' would never fire again. list gives each milestone its ticket counts, marks one whose Goal is still the scaffold placeholder as undefined, and marks a complete one complete. show prints the file plus its tickets grouped by status, what it requires, what is still outstanding and what is no longer blocking it. evidence adds a file that proves the milestone - the verify report at its boundary, a screenshot - to its `## Evidence` section, the same line and the same rules as ticket evidence, and show --json returns it as evidence: [{ date, path, note, local }]. fold archives a completed milestone's done/ tickets into one compact .factory/milestones/<id>-archive.md summary and removes the archived done/ files while preserving their ids and evidence links.",
  },
  skills: {
    usage: "factory skills [list|drift|enable <name>|disable <name>|sync]",
    summary: "Turn a project's harness skills on and off. Each change rewrites the agreement.",
    detail:
      "In a project, .factory/cli.mjs has no templates beside it. list and enable then read the templates of the harness that last installed this project (.factory/state/source), when that harness is still on this machine. Without it, list shows the installed skills only and enable says to run it from the harness or the app. sync re-renders the agreement's skills region so a project skill - a folder under .claude/skills/ whose SKILL.md says scope: project, written by this project's own agent from what a ticket taught it, with learned-from naming the tickets - is listed under Skills this project learned. A move to done runs the same render when a new project skill exists. update and uninstall never touch a project skill. A skill is a folder under .claude/skills/. On means the harness's copy is there, off means no folder is there, and yours means a folder by that name is there that the project wrote itself - it carries no harness: true stamp, and no harness command touches it. Enable copies it in, disable removes it, and both rewrite the agreement's skills region, so the agents' list and the disk never disagree. An optional skill starts off and is installed with --with at create or init, or with enable after. A skill marked default on starts on in every new project and is the same per-project switch: disable turns it off, and its words leave the agreement with it. A skill the agreement leans on cannot be turned off. Disable also names any memory lines or open tickets that still mention the skill's tool, so they can be reworded before an agent relearns it from them. Enable needs the harness's templates; from a project's vendored CLI only list and disable work. Enable, disable and sync refuse, with nothing written, a project whose .factory/version is higher than this harness.",
  },
  review: {
    usage: 'factory review <plan> [<more-plans>...] [--title "<title>"] [--port <n>] [--no-open] [--builtin]',
    summary: "Open plan review on localhost (forked plannotator when installed, built-in fallback otherwise) and wait for approval or comments.",
    detail:
      "Opens the plan in Interrogator, the plan review page of the harness. Uses the installed forked `plannotator` binary on ports 4390-4399 (rotating via /tmp/factory-review-port-<uid> unless --port is given) with PLANNOTATOR_SHARE=disabled, PLANNOTATOR_BROWSER=none, and PLANNOTATOR_NO_DISMISS=1, falling back to the built-in localhost viewer when plannotator is absent (or --builtin is passed). Renders Markdown, Plannotator diagrams, Mermaid, local SVG/PNG assets, answer cards for :::question blocks (a ### Q1: heading is a card only in the built-in viewer; with one in a plan and no block, review prints a warning), and inline comments. Writes .factory/state/review.json while waiting and writes the user's answer to <plan>.review.json. Also watches <plan>.review.json every 400ms so approvals submitted natively in the Harness App Review tab resolve immediately. Auto-closes its tab and exits on submit. Prints `Review: <url>` and hands the url to a viewer through .factory/state/browser.url. When the Harness app takes it, prints `Opened: ...`: the page is open, so do not open it again.",
  },
  diagram: {
    usage: "factory diagram <source> [--out <output.svg>] [--format svg|png]",
    summary: "Render a Python architecture diagram (.py) into .factory/plans/ or validate a Mermaid file (.mmd/.mermaid).",
    detail:
      "For .py files, runs .factory/tools/architecture-diagrams/scripts/generate.py into .factory/plans/ (or --out) and prints the generated file path and Markdown embed line. Exits 3 when Graphviz (dot) is missing. For .mmd/.mermaid files, checks basic Mermaid diagram syntax, optionally writes to --out, and prints a ready-to-embed markdown fence.",
  },
  people: {
    usage: 'factory people [list] | set "<name>" "<what they own>" --state available|not-yet|no',
    summary: "The people and teams that the work depends on, and what an agent can do with no question, from the project rules.",
    detail:
      "Reads `## People` and `## Permissions` of .factory/project.md, the file that factory update never replaces. A person line is `- <name>: <what they own> - <state>, <date>`, and the state is available, not yet or no. set writes the line of one person with the date of today, and adds the `## People` part when it is missing. A second set for the same name replaces its line; with no text for what they own, the old text stays. A wait with --blocker \"<name>\" reads this list: not yet parks the ticket at once with no card, and no refuses the wait. A name matches with no case, space or punctuation: Beyon IT, beyon-it and Beyon IT. are one person. set also changes the open cards of that person: not yet parks each one, and no marks each one on the page as recorded as no; the output names each card. people warns about each line of `## People` in a wrong form, and no wait reads that line. --json returns people: [{ name, owns, state, date }] and permissions (the lines of `## Permissions`).",
  },
  help: { usage: "factory help [command] [--json]", summary: "Show this help.", detail: "" },
};

// F128 and F129: the cards with real choices, the effect of each answer, blockers and old cards.
const CARD_HELP =
  " Each new question needs real choices, as a grilling question has: --yes \"<what occurs on yes>\" makes a yes-no card with Yes - <yes text>, No - <the default> and Not yet; or 2 to 4 --option \"<label> - <what it means and what it costs>\". With neither, the command refuses (exit 2). Each card with a ticket also gets Not yet. --recommend \"<label>\" (yes or no on a yes-no card) puts the mark on one choice; the CLI recommends nothing by itself and refuses a mark on Not yet. The line With no answer stays on the card as text. The same question again on a ticket that waits, or with ask, replaces its choices and keeps its time: so an old card gets real choices. --needs other --why \"<why none of the 7 fits>\" asks outside the 7 reasons: the card says so, and status --json counts such cards in questions.other. --blocker \"<name>\" names the person or team that the question needs: with the state not yet in factory people the ticket parks at once with no card, with no the command refuses, and cards that share a blocker get one group card on the page.";
HELP.ask.detail += CARD_HELP + " ask --unpark <n> brings a parked question back. ask --recheck <n> \"<what you checked>\" keeps an old card.";
HELP.ticket.detail += CARD_HELP + " ticket unpark <id> brings the card of a parked ticket back as it was, and the time of the wait starts again. ticket recheck <id> \"<what you checked>\" records that an agent checked an old card against the board and the memory: the card stays, and the stop check does not ask again for 7 days. A wait on a parked ticket is refused. A wait on a ticket where the user said no prints the old answer.";
HELP.questions.detail +=
  " F128: the answers change the board. Yes closes the wait with the answer \"yes: <yes text>\". No records \"no: <the default>\": a ticket with no work (todo or blocked, no commit) is cancelled with the reason \"the user said no on <date>: <question>\", and the output names each open ticket that it blocks; a ticket with work stays, gets said-no:, and next tells the agent one time to finish it without that step or to cancel it. Not yet parks the ticket: parked: <date>, the wait kept in parked-* fields, no card, next skips it, goal done and the stop hook do not count it, the 3 day rule does not touch it, and status --json lists it in parked: [{ item, title, since, question, blocker }]. With no answer for 3 days, a yes-no card takes its No, and the ticket is held for the user: it is not cancelled. F129: cards that share a blocker get one group card first: Not yet for all, No for all, or I answer them one by one below. A group answer applies to each member card with no own answer, and writes the state of the blocker in factory people. --json also returns groups and stale: the cards older than 7 days that no agent checked within 7 days, each with its keep and close command.";
HELP.questions.detail +=
  " F128 design change: each card headline starts with a reference in square brackets, for example \"[k7f3] Pilot network: May I remove the port rule?\". It is 4 characters a-z0-9 (more when two cards share the start), from the item, the time of the question, the question and the choices; a group card has its own from the blocker and its members. The review tool sends the headline back with each answer, and apply matches an answer only by this reference, to the open card that has it now. An answer with no reference, or with a reference that no open card has, is dropped and reported. --open writes the page to .factory/state/questions-open/<pid>.md with the record of its cards beside it; no other command writes that file, and it leaves with the session. The send applies against that record: comments by their line, and the plan part only when the plan was on that page. --apply <file> with no record (a review file can name its page with pageHash) applies answers by reference and sends each comment to changes. After the send, the output says how many new cards wait on the next page.";
// M27: a ticket that an owner reads cold, proof on request, where we are, the milestone check,
// the known mode, Later and a session that stopped by an error.
HELP.show = {
  usage: "factory show <id> [--short] [--json]",
  summary: "Show a ticket. --short gives what an owner reads: the title, for whom and why, how to try it, the Done when lines and the proof.",
  detail:
    "The same as ticket show. --short prints the title and status, the part \"For whom and why\", the part \"How to try it\", each Done when line with its tick, the proof that the user wants and each proof file: its kind (image, video or other), whether it is on the disk, and what it shows. Guide text counts as not written. --json returns { id, title, status, forWhom, howToTry, doneWhen: [{ text, checked }], proof: { want, files: [{ path, kind, exists, shows }] }, waitingOn, parked }; path is relative to the project root, want is screenshot, video or empty, and parked is the time the ticket parked or null.",
};
HELP.access = {
  usage: "factory access [list] | access check",
  summary: "Check the logins of the access list before the user leaves, and say which expired.",
  detail:
    "Reads \"## Access\" of .factory/project.md: one line for each login, \"- <login>: <state>, expires <when>, renews by <how>\", with an optional \"check: `<command>`\". check runs the command of each login in the project root with a time limit of 20 seconds and no input: exit 0 marks it ok, another exit code marks it expired, and a time limit, a missing command or a login with no check marks it unknown. It keeps no output and prints none, so a token never shows. The states go to .factory/state/access.json. list prints each login with its last state. status --json returns access: [{ name, state, checked }], and the first 3 lines of status and report name each expired login.",
};
HELP.ticket.usage += '\nfactory ticket show <id> --short\nfactory ticket proof <id> screenshot|video|none\nfactory ticket later <id> "<why it is not for now>"\nfactory ticket now <id>';
HELP.ticket.detail +=
  " F132: ticket new writes the parts \"For whom and why\" and \"How to try it\" with guide text, and the line made: <version>. A move to in-review or done refuses a ticket with made: that still has guide text, that has an empty \"How to try it\", or that lists a proof file in \"## Evidence\" that is not on the disk; the error says what to write. A ticket with no made: line moves, with a warning. ticket new warns when the title reads like a file name, a code or an id. F133: proof records the picture that the user wants in proof:. A move to done of a ticket with proof: refuses when no image file (screenshot) or video file (video) of it is in \"## Evidence\" or in .factory/artifacts/ with its id, unless the ticket has a line \"No screen: <why>\". F137: later moves a ticket out of the work of now with its reason (later:, later-why:); next never gives it, goal done does not count it, and a move to in-progress brings it back. now brings it back by hand. status --json lists it in later.";
HELP.goal.usage += "\nfactory goal proof screenshot|video|none\nfactory goal mode known|steps";
HELP.goal.detail +=
  " proof sets the proof request on each open ticket of the goal that has no line \"No screen: <why>\", and ticket new writes it on each new ticket of the goal; none clears it. mode records how the goal builds: steps (the default) or known, one plan with no stop between scopes. In the known mode, next and the move texts say that a normal-risk ticket needs its green checks only, and the one review comes at milestone check. status --json returns mode. The proof request and the mode live in .factory/state/goal.json, and goal done clears them. goal done is also refused while a complete milestone of the goal, made by this version (made: in its file), has a milestone check that failed, timed out or did not run; an older milestone gives one warning line.";
HELP.milestone.usage += '\nfactory milestone check <id> [--limit <minutes>] [--no-tests "<why>"] [--reviewed "<what you reviewed and what you found>"] | --answer "<what code you deleted, or nothing and why>"\nfactory milestone budget <id> <time>|none';
HELP.milestone.detail +=
  " check runs the command after \"- Tests:\" under \"## Checks\" of .factory/project.md as a heavy check, with a time limit of 30 minutes (--limit sets it), and lists each line of the brief that the milestone serves with no done ticket, or with no done ticket that has proof. The result is passed, failed or timed out: a run that hits its limit says timed out, not failed. With no test command, the check says so; a milestone made by this version fails until the project rules have a test command or --no-tests \"<why>\" records the reason in \"## No tests\" of the milestone file, which the output shows each time. An older milestone is not held for it. The result goes to the part \"## Milestone check\" of the milestone file, and the command exits 1 unless it passed. A red test can stay only on the list of known red checks of the project rules, and the test command skips it. milestone new writes made: <version>. fold refuses such a milestone until the last check passed; an older milestone folds with one warning line. The check asks one time what code can be deleted; --answer records the answer in \"## Code to delete\". In the known mode it holds the one review of the milestone: it does not pass until --reviewed \"<what you reviewed and what you found>\" (5 words or more) records it in \"## Review\". Each check records what it covered: the tickets of the milestone with their status, and the commit of HEAD. fold and goal done need a new check when a ticket joins or changes status, or when a commit outside .factory/ lands after it. A milestone above the checks-from mark of .factory/config, which create, init and update write one time, is new with or without made:. budget sets the time budget of a scope (4h, 90m, 1.5d): its clock starts at the first ticket in progress (started:), or at the time it is set when work started before, and when the work passes it, next says to record the rest with ticket later and move to the next scope.";
HELP.status.detail +=
  " M27: status starts with 3 lines: finished or not (with the lines of the brief that work), where to open it (the lines of \"## Where to open it\" in .factory/project.md, \"- <environment>: <url>\"), and what is left, with each expired login. --json returns where: { finished, goal, linesWork, linesTotal, open: [{ env, url }], left, expired }, access: [{ name, state, checked }], mode (steps or known), later: [{ item, title, why, since, kind: later|parked, question, blocker }] and stalled: [{ session, host, since, minutes, tickets }] and checksOff, the moves since the last report that the ticket check let through while it was off; each one is a warning line in the move, a line in the changes log and a warning in the report. A session is stalled when it holds a ticket in progress, has no sign of life for 10 minutes or more, and its last turn did not end with an allowed stop of the stop check, which records each allowed stop. report starts with the same 3 lines.";
HELP.review.detail += " When the user sends the page, the last line of the output is \"The user sent the page. Read the answers above and continue.\" (not with --json), and .factory/state/answered.json gets { at, kind: plan or questions, title, file, session }. Start the command as a background job of your host with a time limit, never in a detached shell, so the end of the command wakes the session.";
HELP.questions.detail += " questions --open ends the same way as review: the last line says that the user sent the page, and .factory/state/answered.json gets kind questions.";
HELP.memory.detail += " supersede and retire also print each open ticket and each open question whose text names the old decision id. Check each one, and cancel or update it. Nothing changes by itself.";

function cmdHelp(positional) {
  const which = positional[0];
  if (which) {
    const entry = HELP[which];
    if (!entry) fail("no-such-command", `no command '${which}'`, { command: "factory help" });
    return out(
      { status: "ok", command: "help", subject: which, ...entry },
      `${entry.usage}\n\n${entry.summary}${entry.detail ? "\n\n" + entry.detail : ""}`,
    );
  }

  const commands = Object.entries(HELP).map(([name, e]) => ({ name, usage: e.usage, summary: e.summary }));
  // The overview is read in each session, so it names each command once, by its use. The
  // detail is in factory help <command>.
  const groups = { work: ["next", "ticket", "show", "start", "done", "changes", "review", "diagram", "goal", "ask", "questions", "pause", "status", "report"], record: ["memory", "people", "access", "brief", "milestone", "agent", "session", "slot"], measure: ["verify", "target", "size"] };
  const grouped = Object.values(groups).flat();
  groups.setup = Object.keys(HELP).filter((name) => !grouped.includes(name));
  const hereRoot = findRoot(process.cwd());
  const gates = hasReviewGates(hereRoot);
  const flow = gates ? STATUSES : ["todo", "in-progress", "done"];
  const human = [
    "factory - the work board of this project. factory help <command> for detail. Each command takes --json.",
    "",
    ...Object.entries(groups).map(([group, names]) => `  ${group.padEnd(8)} ${names.join(", ")}`),
    "",
    "Most used:",
    '  factory ticket new "<title>" --milestone <id>',
    '  factory memory add "<title>" "<text>"',
    '  factory milestone new "<title>"',
    '  factory brief set "<one need for each line>"',
    '  factory report "<what the user asked for>" "<bullet>"',
    "",
    `Flow: ${flow.join(" -> ")}.${gates ? "" : " in-review is optional (review-gates: on in .factory/config)."} ${PARKED.join(" and ")} sit off it.`,
    `Mode: ${PATHS.config} says mode: local or mode: cloud. Missing means local.`,
    "Exit codes: 0 ok, 2 invalid request, 3 not a factory project, 4 unexpected error.",
  ].join("\n");

  const stale = staleInstall(hereRoot);
  const behind = harnessBehind(hereRoot);
  out(
    {
      status: "ok",
      command: "help",
      commands,
      exitCodes: { 0: "ok", 2: "invalid request", 3: "not a factory project", 4: "unexpected error" },
      // The flow, and the two folders off it. Kept apart because they mean different
      // things: one is the path work walks, the other is where work leaves the path.
      statuses: STATUSES,
      defaultFlow: flow,
      parkedStatuses: PARKED,
      modes: { file: PATHS.config, values: ["local", "cloud"], default: "local", outbox: PATHS.outbox },
      layout: layout(),
      ...(stale ? { stale } : {}),
      ...(behind ? { behind } : {}),
    },
    human +
      "\n\nPaths:\n" +
      Object.entries(layout())
        .map(([k, v]) => `  ${k.padEnd(11)} ${v}`)
        .join("\n") +
      (stale ? `\n\nstale install: ${stale.message}` : "") +
      (behind ? `\n\nharness behind: ${behind.message}` : ""),
  );
}

// ─────────────────────────────────────────── main

function main(argv) {
  // Before the parse, so a flag error answers in JSON too (audit CLI-L7).
  JSON_MODE = argv.includes("--json");
  const { positional, flags } = parseArgs(argv);
  JSON_MODE = Boolean(flags.json);

  const command = positional.shift();

  // `factory ticket new --help` is the help of ticket (audit CLI-L9).
  if (flags.help && command && command !== "help") return cmdHelp([command]);
  if (!command || flags.help || command === "help") return cmdHelp(positional);

  selectTemplate(command, positional, flags);

  switch (command) {
    case "create":
      return cmdCreate(positional, flags);
    case "init":
      return cmdInit(positional, flags);
    case "scout":
      return cmdScout(positional, flags);
    case "uninstall":
      return cmdUninstall(positional, flags);
    case "update":
      return cmdUpdate(positional, flags);
    case "next":
      return cmdNext(requireRoot(flags), flags);
    case "start":
      return cmdStart(requireRoot(flags), positional, flags);
    case "done":
      return cmdTicketDone(requireRoot(flags), positional, flags);
    case "changes":
      return cmdChanges(requireRoot(flags), flags);
    case "review":
      return cmdReview(positional, flags);
    case "diagram":
      return cmdDiagram(positional, flags);
    case "pause":
      return cmdPause(requireRoot(flags));
    case "ask":
      return cmdAsk(requireRoot(flags), positional, flags);
    case "questions":
      return cmdQuestions(requireRoot(flags), positional, flags);
    case "people":
      return cmdPeople(requireRoot(flags), positional, flags);
    case "status":
      return cmdStatus(requireRoot(flags));
    case "brief":
      return cmdBrief(requireRoot(flags), positional, flags);
    case "size":
      return cmdSize(requireRoot(flags), flags);
    case "session": {
      const root = requireRoot(flags);
      const sub = positional.shift();
      if (sub === "limited") return cmdSessionLimited(root, flags);
      if (sub === "review") return cmdSessionReview(root, flags);
      return fail("bad-args", "session takes: limited, review", { command: "factory help session" });
    }
    case "slot": {
      const root = requireRoot(flags);
      const sub = positional.shift();
      if (sub === "take") return cmdSlotTake(root, flags);
      if (sub === "free") return cmdSlotFree(root, flags);
      if (sub === "list" || !sub) return cmdSlotList();
      return fail("bad-args", "slot takes: take, free, list", { command: "factory help slot" });
    }
    case "memory": {
      const root = requireRoot(flags);
      const sub = positional.shift();
      if (sub === "add") return cmdMemoryAdd(root, positional, flags, null);
      if (sub === "supersede") return cmdMemoryAdd(root, positional.slice(1), flags, String(positional[0] || "").toUpperCase());
      if (sub === "retire") return cmdMemoryRetire(root, positional);
      if (sub === "show") return cmdMemoryShow(root, positional);
      if (sub === "list" || !sub) return cmdMemoryList(root);
      if (sub === "index") return cmdMemoryIndex(root);
      if (sub === "migrate") return fail("removed", "memory migrate left in version 43.");
      return fail("bad-args", "memory takes: add, supersede, retire, show, list, index", { command: "factory help memory" });
    }
    case "goal": {
      const root = requireRoot(flags);
      const sub = positional.shift();
      if (sub === "done") return cmdGoalDone(root, positional, flags);
      if (sub === "continue") return cmdGoalContinue(root);
      if (sub === "proof") return cmdGoalProof(root, positional);
      if (sub === "mode") return cmdGoalMode(root, positional);
      return fail("bad-args", "goal takes: done, continue, proof, mode", { command: "factory help goal" });
    }
    case "verify": {
      const root = requireRoot(flags);
      const sub = positional.shift();
      if (sub === "run") return cmdVerifyRun(root, positional, flags);
      if (sub === "ids") return cmdVerifyIds(root);
      return fail("bad-args", "verify takes: run, ids", { command: "factory help verify" });
    }
    case "target": {
      const root = requireRoot(flags);
      const sub = positional.shift();
      if (sub === "run") return cmdTargetRun(root, positional);
      if (sub === "show") return cmdTargetShow(root, positional);
      if (sub === "reset") return cmdTargetReset(root, positional);
      return fail("bad-args", "target takes: run, show, reset", { command: "factory help target" });
    }
    case "report":
      return cmdReport(requireRoot(flags), positional, flags);
    case "skills":
      return cmdSkills(positional, flags);
    case "agent": {
      const root = requireRoot(flags);
      const sub = positional.shift();
      if (sub === "start") return cmdAgentStart(root, positional, flags);
      if (sub === "done") return cmdAgentDone(root, positional);
      if (sub === "list" || !sub) return cmdAgentList(root, flags);
      return fail("bad-args", "agent takes: start, done, list", { command: "factory help agent" });
    }
    case "ticket": {
      const root = requireRoot(flags);
      const sub = positional.shift();
      if (sub === "new") return cmdTicketNew(root, positional, flags);
      if (sub === "move") return cmdTicketMove(root, positional, flags);
      if (sub === "done") return cmdTicketDone(root, positional, flags);
      if (sub === "release") return cmdTicketRelease(root, positional, flags);
      if (sub === "wait") return cmdTicketWait(root, positional, flags);
      if (sub === "unpark") return cmdTicketUnpark(root, positional);
      if (sub === "recheck") return cmdTicketRecheck(root, positional);
      if (sub === "own") return cmdTicketOwn(root, positional, flags);
      if (sub === "block") return cmdTicketBlock(root, positional, flags);
      if (sub === "list") return cmdTicketList(root, flags);
      if (sub === "show") return cmdTicketShow(root, positional, flags);
      if (sub === "serves") return cmdTicketServes(root, positional);
      if (sub === "touches") return cmdTicketTouches(root, positional);
      if (sub === "renumber") return fail("removed", "ticket renumber left in version 43.");
      if (sub === "checks") return cmdTicketChecks(root, positional, flags);
      if (sub === "evidence") return cmdEvidence(root, "ticket", positional);
      if (sub === "proof") return cmdTicketProof(root, positional);
      if (sub === "later") return cmdTicketLater(root, positional, flags);
      if (sub === "now") return cmdTicketNow(root, positional, flags);
      return fail("bad-args", "ticket takes: new, move, done, release, own, wait, unpark, recheck, block, serves, touches, checks, evidence, proof, later, now, list, show", { command: "factory help ticket" });
    }
    case "milestone": {
      const root = requireRoot(flags);
      const sub = positional.shift();
      if (sub === "new") return cmdMilestoneNew(root, positional);
      if (sub === "list") return cmdMilestoneList(root);
      if (sub === "show") return cmdMilestoneShow(root, positional);
      if (sub === "requires") return cmdMilestoneRequires(root, positional, flags);
      if (sub === "evidence") return cmdEvidence(root, "milestone", positional);
      if (sub === "fold") return cmdMilestoneFold(root, positional);
      if (sub === "check") return cmdMilestoneCheck(root, positional, flags);
      if (sub === "budget") return cmdMilestoneBudget(root, positional);
      return fail("bad-args", "milestone takes: new, list, show, requires, evidence, fold, check, budget", { command: "factory help milestone" });
    }
    case "show":
      return cmdTicketShow(requireRoot(flags), positional, flags);
    case "access":
      return cmdAccess(requireRoot(flags), positional);
    default: {
      // A near name ("milestones" for "milestone") gets the right command and its syntax.
      const near = String(command).length >= 3 && Object.keys(HELP).find((name) => name.startsWith(command) || String(command).startsWith(name));
      return fail("no-such-command", near ? `no command '${command}'. The command is '${near}'.` : `no command '${command}'`, { command: near ? `factory help ${near}` : "factory help" });
    }
  }
}

// fail() exits by itself, so anything landing here is unexpected - a permissions error,
// a directory that is suddenly a file. It still comes out as the documented error shape
// and exit code, never as a raw stack trace.
function handleUnexpected(e) {
  const body = { status: "error", error: { code: "unexpected", message: e?.message || String(e) } };
  if (JSON_MODE) process.stdout.write(JSON.stringify(body, null, 2) + "\n");
  else process.stderr.write(`error: ${body.error.message}\n`);
  process.exit(EXIT.unexpected);
}

try {
  const res = main(process.argv.slice(2));
  if (res && typeof res.then === "function") res.catch(handleUnexpected);
} catch (e) {
  handleUnexpected(e);
}
