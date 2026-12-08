---
name: harness-cli
description: Use the factory CLI to read this project's work items, write tickets, and pick up the next one. Use at the start of a session, after finishing an item, when writing a ticket, or when unsure what to work on next.
menu: how to drive the CLI, the ticket format, and the work loop
order: 3
optional: true
harness: true
---

# The factory CLI

`factory` holds this project's work: tickets, milestones, and what comes next. It runs checks only
for `./factory verify run`, and it does not gate you. It answers one question: what to do now.

## Learn the surface first

Run `./factory help`, then `./factory help <command>` for any command you are about to use. Do this once
per session, before your first call. The CLI is the single source of truth for its own flags, so
this skill does not restate them.

**Done when:** you can name the commands you are going to use in this session.

## The loop

```
./factory next --json                                      ->  the next unblocked item, or nothing
./factory start <id>                                       ->  move to in-progress (and take a slot with --slot)
   build it
   test it, per AGENTS.md "Verification and checks"
   commit it - the commit lands only after the checks ran green
./factory done <id> --behavior "<what>" --where "<env>"    ->  record checks/evidence, log change, move to done
./factory changes                                          ->  show finished behavior summaries and answers
./factory questions --open                                 ->  all open questions on one page, when no other work is left
./factory report "<asked>" "<bullet>"...                   ->  once, when the goal is done
```

`./factory start <id>` and `./factory done <id>` are the lean compound commands. The lower-level
commands (`./factory ticket move <id> in-progress|in-review|done`, `./factory ticket checks`,
`./factory ticket evidence`) still work when review gates are enabled or when attaching extra proof.
Other useful commands: `./factory review <pages> --title "<title>"` opens the built-in local review
page, and `./factory scout` runs a deterministic brownfield trust scan on inherited repositories.

Start `./factory review` and `./factory questions --open` as a background job of your host, with a
time limit (in Claude Code: the Bash tool with `run_in_background` and a `timeout`). Never start
them in a detached shell (`&`, `nohup`, `setsid`). When the user sends the page, the command ends,
and the end wakes the session. Its last line says: "The user sent the page. Read the answers above
and continue." Read the answers and continue the work.

## The milestone check, the known mode and Later

At the end of a milestone, run `./factory milestone check <id>`. It runs the command after
`- Tests:` in `.factory/project.md` and lists each line of the brief that the milestone serves with
no done ticket or no proof. It says passed, failed or timed out, and `milestone fold` waits until it
passes. It asks one time what code can go: delete it, then `./factory milestone check <id> --answer
"<what you deleted>"`.

In the known mode (`./factory goal mode known`), a normal-risk ticket needs its green checks only.
The one review of the milestone comes at the milestone check: it does not pass until you record
it with `./factory milestone check <id> --reviewed "<what you reviewed and what you found>"`. Give each scope a budget with
`./factory milestone budget <id> 4h`. When the work passes it, `next` says so: record the rest with
`./factory ticket later <id> "<why>"` and continue with the next scope.

A ticket in review has 2 states. `proof` is the default: it is your work. Prove each "Done when"
line on the environment that it names, record the evidence, and move it to done. `user` hands it
to the owner: `./factory ticket review <id> user --why "<what only you can try, and why I
cannot>"`. When you cannot prove it now, use one of 4 exits that the owner sees:

- wait on a login: `./factory ticket wait <id> --login "<name>"`
- ask the owner: `./factory ticket wait <id> "<question>" --needs <reason> --yes "<what occurs>" --context "<what the work is, why it matters>" --recommend "<yes or no> - <why>"`
- wait on another ticket: `./factory ticket block <id> <other id>`
- put it in Later with a reason: `./factory ticket later <id> "<why>"`

One card on the question page asks for each expired login. A login check runs only on request:
`./factory access check`, `./factory status`, or the answer "I renewed it" on the card. When a
check passes, the tickets of the login are free. `next` and the stop hook run no check. With no
free work, the stop hook asks you one time to run `./factory access check`.

At most 3 milestones are in work (`milestones-in-work:` in `.factory/config`). `next` finishes the
oldest first. A bug that breaks live use is free of the limit: `ticket new --type bug --breaks-live`.
In a project with a brief, each new ticket names its line: `--serves R2`, or `--serves outside
--why "<reason>"`.

The memory has 2 shelves. The index holds rules, preferences and live decisions. The archive holds
records of tickets and results of runs: `./factory memory add --type record|run-result` goes there
at once, `./factory memory archive --auto` moves exact copies and lists the records for you to read, `./factory memory find <words>`
searches both, and `start` prints the entries that fit the ticket.

Where the user reads a plan, a question or the state:

- A plan, a question for the user, or a status is never a new HTML page. A plan is a file in
  `.factory/plans/` that the user reads on the review page: `./factory review <plan>`.
- When the user asks where to see a plan or the state, give the path or the review link, and the
  3 first lines of `./factory status`: `./factory review --list` prints both. Make no new page for it.
- Open a browser window only when the user asks for it, or when you start a review page for the
  user's answers. A mock or a diagram goes inside the plan.

`./factory ticket later <id> "<why>"` takes work out of the work of now: `next` does not give it.
`./factory ticket now <id>` brings it back. `status --json` lists it in `later`, with parked work.

`next` also lists `alsoReady`: the other free tickets of the goal. Start an agent for each one
that touches other files, with a slot for each. The `parallel-agents` skill has the rules.

When `ticket move ... done` reports `milestoneComplete`, that was the last open ticket in the
milestone: a natural place to stop and verify, though not the only one. Whether you verify here, or
did it earlier at a ticket that carried more risk, is your call. Then keep going - a milestone
boundary is somewhere to check the work, not somewhere to hand back the turn.

A ticket names the files that prove it under `## Evidence` - a verify report, a screenshot, a log -
so a person can open the proof. Name an evidence file with the ticket id, under
`.factory/artifacts/` (`verify-F003.md`, `F003-reset-form.png`), and the move to `in-review` or
`done` links it by itself. `./factory ticket evidence` is for a file named some other way, or for
a note on what it shows. `FORMATS.md` has the line format.

Keep going while the session goal has work you can do. `next` chooses a board item; it does not
track live child agents, renders, or commands. A `stop` result does not prove those jobs finished.
Do not take unrelated work only because the board returns it.

If a child or job you started still serves the goal, use the current runtime's wait or result
tool, then collect and verify its result before ending the task. When a job hangs past its
timeout, stop it, fix the cause and run it again. When it is healthy, continue to wait. Under
Claude Code, the stop hook pushes again for a job past its timeout. A background shell without a
`timeout` gets 30 minutes, and a subagent gets 60 minutes. A timeout or a progress update
is not a handoff. Use `ticket block` for a dependency on another ticket and `ticket wait` for
something a person must supply. Neither command is a substitute for awaiting your own live work.

The first path of a new goal comes first. A new milestone file has a line `Runs end to end:`.
While the milestone has no done ticket and that line is empty, `next` asks for the smallest
end-to-end slice: one path a user can run. Run the slice. Then write its command or url
on the line.

## The recipe and the feature map

`.factory/verify.md` is how a checker starts the product and uses it as a user. Do not write it
first. The first slice already starts and drives the product: save the commands that worked into
the recipe. A recipe counts only after one real run from zero. When a user-facing ticket moves to
`done` and the feature map does not name it, the move warns. Add the entry then, while you still
know how a user reaches the feature. Two filled examples:

A web app:

```
- Start from zero: npm ci && npm run db:reset && PORT=3000 npm run dev
- Health check: curl -fs http://localhost:3000/health
- Drive: open http://localhost:3000, sign in as the "Seeded user" of credentials.md
- Proof: the dashboard shows "3 open orders"
- Stop and clean up: kill <pid of the dev server>; npm run db:drop

### Password reset (F012, B019)
- Get to it: the sign-in page, "Forgot password"
- Use it: enter the email, open the link in the email of the local mail catcher, set a password
- Traps: a used link shows "This link has expired", not an error page
```

A command line tool:

```
- Start from zero: go build -o /tmp/tool ./cmd/tool
- Health check: /tmp/tool --version prints the version
- Drive: /tmp/tool convert testdata/small.csv --to json
- Proof: the output is a JSON array of 3 objects, and the exit code is 0
- Stop and clean up: rm /tmp/tool

### Convert (F004)
- Get to it: tool convert <file> --to json|yaml
- Use it: pass a CSV file with a header line
- Traps: a file with no header line exits 2 and names the line
```

When a "Done when" line names an environment and the ticket links no evidence, a move to `done`
warns. The words are a url, live, staging, production and dev. The move still works. Run the
line once on that environment, keep a screenshot or a log, and record it with `ticket evidence`.

## Check receipts

Two kinds of receipt exist. `./factory verify run "<command>"...` is the one the CLI writes
itself: it runs each check in the project root, records the real exit code and duration, the
full commit, the worktree state and the machine, and writes
`.factory/artifacts/verify-<label>.json`. A failing check makes the result `fail` and the
command exits 1. Run it at a boundary with the project's full checks, commit the receipt, and
the push reminder anchors on that revision. Use `--scope <paths>` for a receipt that proves one
surface only; it never moves the anchor. Use `--label <id>` to name the file after the milestone.

`./factory ticket checks <id> --receipt <path>` records caller-reported JSON evidence on a
ticket. The CLI does not execute that command. Include `command`, `environment`, `revision`
(the full git commit ID), `worktree` (`clean` or a SHA256 digest), `scope` (a nonempty array),
`exitCode: 0`, `startedAt` (an ISO timestamp) and `durationMs`. Keep secrets out of it.
A ticket receipt never grants reuse and never advances the repository anchor. Check that source,
dependencies, environment and acceptance criteria still match before using earlier evidence.

## The progress report

The user reads `.factory/progress.md`, not the tickets. Report once for each goal, not for each
ticket. At the end of the goal, run
`./factory report "<what they asked for, in their words>" "<bullet>" "<bullet>"`. For a goal of
one ticket, add `--ticket <id>`.
Bullets say what works now, what comes next, and what only the user can do, in plain words. Say
where each result runs: "live on <environment>" or "not live yet". For a step that only the user
can do, say what you tried: the command prints each open wait with its tried text. The command
keeps the report at the top of the file, newest first, and the Stop hook commits it with the rest
of the board. Then put the same bullets in your reply to the user, word for word. The command's
output is a tool result, and the user does not see tool results.
At the end of a goal, before the last report, do the session review of the `session-review` skill.
`./factory session review` prints the facts of the session, and `goal done` reminds you of it.

## Milestones

A milestone is created with its Goal and its "Ships when" list written in the same breath: run
`./factory milestone new "<title>"`, then fill in the file it names, before writing any ticket for
it. A title alone is not a milestone, and `./factory milestone list` marks one whose Goal was never
written as `undefined`.

`./factory milestone show <id>` is how a fresh session orients: it prints the milestone and its
tickets grouped by status, so you can see what it is and where it stands in one command.

A returned item that belongs to the session goal is not a moment to check in: take it. Every
result carries a `hint` with the exact command to run next, so there is never a guess about the
next move. The reason `next` exists is so the work continues without a human in the loop for
every step.

**Done when:** the session goal and its required jobs and reviews are complete, or every remaining
item has a real recorded blocker. Before the handoff, an unapproved plan can also be a stop.

## Where you genuinely stop and ask

AGENTS.md "Questions and defaults" is the rule. Before the handoff, settle the plan with the user.
After it, an order, a priority or a reversible choice gets a default and `./factory memory add`.
Do not wait for a second approval for work the user already approved. A running agent or render
is not a question.

Before a question, check with your own tools what you can check. Use search, the code, the
memory, the CLI, the API and a headless browser. A fact that you can find is not a question. Ask the user
only for one of these 7 reasons. Give the reason with `--needs`:

- `money` - a paid run, a larger budget or a new paid service
- `access` - a token, an account or a login that only the user can get
- `no-undo` - a deletion of data, a change of a live app, or a message to people outside
- `people` - a step that needs another person, for example IT or security
- `direction` - what to build, and for whom
- `look` - a choice between designs
- `limit` - a stated limit or rule that you want to bend

If none fits, do not ask. Decide yourself, record the decision with `./factory memory add`, and
continue. `ask` and `ticket wait` refuse a question with no reason from the list. A real question
outside the 7 reasons is rare: `--needs other --why "<why none of the 7 fits>"`. The card says
that it is outside the 7 reasons, and `status --json` counts such cards in `questions.other`.

A hand test is not a question. Make your own test account and test headless. Write what only the
user can try in the feature map entry of the ticket in `.factory/verify.md`. The move to done
prints "Ready to try", and `status` lists it.

Only a ticket that cannot pass without the answer gets `./factory ticket wait <id> "<question> -
default: <what you do>" --needs <reason> --option "<label> - <what occurs>" --option "<label> - <what occurs>" --recommend "<label> - <why>"
--context "<what the work is>" --tried "<what you tried>"`. `--tried`
records the attempt in the `tried:` field of the ticket, and `status` and `next` show it with the
question. Write each card as a grilling question: a headline, the context, 2 to 4 real choices
each with its consequence, and the one that you recommend. The CLI refuses a question with no
choices:

- `--option "<label> - <what it means and what it costs>"`, 2 to 4 times, makes a choice card.
  Give the real alternatives. This is the usual card.
- `--yes "<what occurs on yes>"` makes a yes-no card: "Yes - <yes text>", "No - <the default>" and
  "Not yet". Use it only when one action is the only real choice.
- `--recommend "<label> - <why>"` (or `yes - <why>`) is required. Say what you pick and why, in 4
  words or more. The review page tags that choice and offers "Accept recommended".
- `--context` is required, 12 words or more: what the work is, why it matters, and what changes
  for the user. The question itself is 35 words at most. Use no ticket id.

Each card with a ticket also gets "Not yet". The page has its own field for free text. The default
is the safe path: what occurs when the user does not answer. For `money`, `no-undo` and `limit`,
the CLI refuses a default that spends, deletes, sends, deploys or bends a rule. With no answer,
a yes-no card and a question for these 3 reasons stay open: you do not do it, and the card waits
for the user. Only a choice card for another reason takes its default after 3 days. The same
question again, with new choices, replaces the choices and keeps the time of the wait.

Each answer changes the board:

- Yes closes the wait. The answer is "yes: <yes text>".
- No closes the wait. A ticket with no work (todo or blocked, no commit) is cancelled with the
  reason. The output names each ticket that it blocks: cancel or change each one. A ticket
  with work stays, and `next` tells you one time: finish it without that step, or cancel it. A new
  wait on it shows the old answer. Do not ask the same thing again.
- Text that is not a button is the user's own words. The wait closes, and `next` tells you one
  time: do only what the words clearly allow. For `money`, `no-undo` and `limit`, own words do
  not approve the step: ask again with the words quoted.
- A note of the user goes with the answer to the ticket and to `./factory changes`. Read it.
- Not yet parks the ticket: no card, `next` skips it, and `goal done` and the stop hook do not
  count it. `status --json` lists it under `parked`. `./factory ticket unpark <id>` (or
  `./factory ask --unpark <n>`) brings the card back when the user asks.

`./factory people` lists the people and teams of `## People` in `.factory/project.md`, and the
lines of `## Permissions`. `./factory people set "<name>" "<what they own>" --state
available|not-yet|no` writes a line with the date. Name the person that a question needs with
`--blocker "<name>"`. With the state not yet, the ticket parks at once with no card. With no, the
CLI refuses: cancel the ticket or change the design. Cards with the same blocker get one group
card: "Not yet for all", "No for all", or one by one. A group answer sets the state of the
blocker.

A card can get old. Before the page is ready, the stop hook gives one push for each card that is
older than 7 days. Check it against the board and the memory. Then keep it or close it. Keep it
with `./factory ticket recheck <id> "<what you checked>"`, or with `./factory ask --recheck <n>
"<what you checked>"` for a question with no ticket.

Collect the questions, and ask them in one batch. Do all work that needs no answer first. That is
the other tickets, and the work with no ticket that you named in your reply. A wait stops only its
own ticket. Do not build a waiting ticket with its default. When no other work is left,
`./factory questions --open` shows each open question with a reason as a card on one page. The
stop hook also writes that page and marks it ready when no work is left. Do not
write the questions in your reply and do not build a question page of your own. When the user
sends the page, the CLI writes each answer on its ticket and closes its wait. An answer arrives
through `./factory changes`: "Answer for <item>: <answer>". Read it and continue the work.

Some questions belong to no ticket: a plan that waits for approval, or a product choice. Record each
one with `./factory ask "<question>" --needs <reason> --yes "<what occurs>" --context "<what the work is, why it matters>" --recommend "<yes or no> - <why>" --tried "<what you tried>"
[--default "<what you do>"]`. Add `--blocks-goal` for a question that the goal itself waits on. A question without
`--blocks-goal` blocks no work, as a ticket wait does. While free work is on the board, `next` hands
it out, and the stop hook pushes it as it pushes any other work. A question never lets you stop
while free work is left. A question that was open before this turn gets one push when its page was
ready before this turn. Then do the work that needs no answer, and stop again. OS notifications are off by default;
`notify: on` in `.factory/config` turns them on for open question batches. When the user answers
in the session, record it with `./factory ask --answer <n> "<answer>"`. `./factory ask --list`
shows each open question.

A question with a reason and a default takes its default after 3 days with no answer.
`question-default-after: 3d` in `.factory/config` sets the time, and `off` turns it off. `status`
then lists it as decided, with the reason "no answer in 3 days". For `money`, `no-undo` and
`limit` the answer is then no: do not do what the question asked about. For the other reasons the
default stands. In both cases its ticket goes to the user, and you do not build it. After the
user's answer, `./factory ticket own <id> --clear` gives the ticket back. A question with no
default waits for the user.

Before the user leaves, run `./factory access check`, and record each login or access step that
the goal needs as a wait, with the command that you ran. When the user asks what waits or what is
left, answer from the first 3 lines of `./factory status`: finished or not, where to open it, and
what is left.

`./factory report` lists each ticket that reached done since the last report. Start your reply
with `Done:` and one line for each: what a person can do now, and where to try it. Write it for a
person who did not see the work: no ticket id, no internal name, no test detail. Decisions come
after that, and only the ones with no default.

A question with a default holds no work: take the default, continue, and do not ask it again. A question that is already open is not recorded a second time.
When the cause of a question ends, for example a login that works again, clear it:
`./factory ask --clear <n>`. `--blocks-goal` is only for a question with no default.

Add `--undo "<how to reverse it>"` to an ask or a wait with a default when the choice is cheap to
change later: a layout, a name, an order, a library that is easy to swap. With no answer after 30
minutes (`default-after:` in `.factory/config`), the CLI takes the default: `./factory ask --decided`.
Never mark production, deleted data, money, secrets, a push, a message to people or a stated limit.
When the user reverses one: `./factory ask --reversed <n> "<what the user said>"`, then do the undo.

## Work modes

`.factory/config` holds the harness switches, one `key: value` per line. The mode describes
how the user works with the agent. It does not describe the machine location.

- `mode: local` is the default. The user works directly with the agent, including through
  the browser-hosted Harness on a remote machine.
- `mode: cloud` means unattended work, such as the optional Orbit factory. Questions and
  reports go to `.factory/state/outbox.jsonl`, one JSON object per line, for a bridge to read.
  There is no approval step: write the plan into the ticket, print the handoff line, and build.

Direct work and unattended work must use separate checkouts, boards, and agent sessions.
Do not connect the Orbit bridge to an interactive checkout. The web UI does not need the
bridge or its codebase registration.

In `mode: cloud`, the Claude Code hooks refuse direct questions and dangerous commands. Other
runtimes obey the same rules without those hooks.

Both modes use the same `./factory`, `.factory/`, `AGENTS.md`, skills, and host adapters.
The repository must track these files for a clone to include them. Use `factory init`
for a clone without them, or `factory update` for an existing harness project.

## Unattended output and guards

- `./factory ticket wait <id> "<what>" --needs <reason> --yes "<what occurs on yes>" --context "<what the work is, why it matters>" --recommend "<yes or no> - <why>" [--to requester|admin]` appends
  `{ kind: "question", to, ticket, text, at }`. Without `--to`, a question about access,
  credentials, permissions, tokens, environments or deploys goes to the admin, the rest to the
  requester.
- `./factory report` appends `{ kind: "report", ticket, asked, bullets, at }`.
- `./factory ticket move <id> in-review` and `done` append `{ kind: "status", ticket, title, from, to, at }`.
- A refused command appends `{ kind: "refused", command, rule, at }`.

Two PreToolUse hooks do the refusing on Claude Code. In every mode, `cloud-guard.mjs` refuses
`pkill`, `killall` and a kill of the PIDs that `pgrep` or `pidof` finds, Bash heredocs containing
backticks/`$(`/`${`, direct `plannotator annotate` calls, and (when `checks: remote` is set in
`.factory/config`) local tests, lint, type checks, builds and local Docker stacks. In cloud mode,
`AskUserQuestion` is denied, its text is sent to the outbox, and the answer tells you to record it
with `ticket wait` and go on. Bash is also denied for `git push --force`, `rm -rf` outside
the project, `DROP TABLE`, `DROP DATABASE`, `TRUNCATE`, `terraform destroy`, `sst remove`, and any
command naming a stage called `prod` or `production`. `deploy: staging` in the config names the
one environment you can deploy to without another approval. A normal push to `main` or `master`
is not on this hook's refusal list. Agent permissions and service access still apply in both modes.
A user request or ticket must authorize the deployment target. Changing the mode does not grant
permission to deploy.

## Host wiring

The stop decision is one engine, `.factory/hooks/engine.mjs`, with one adapter for each host.
Claude Code is wired in each project. Codex, Cursor and OpenCode are wired only when their command
is on the PATH or the project has their files. `hosts:` in `.factory/config` records the list.
`factory update --hosts codex,cursor` changes it, and removes the unchanged wiring of a host that
leaves the list.

`cloud-guard.mjs` (including `checks: remote`), `cloud-question.mjs`, `context-recovery.mjs`,
`board-commit.mjs` and `verify-reminder.mjs` run on Claude Code only today. On Codex, Cursor and
OpenCode, `checks: remote` and command rules are agreement guidelines, not hook enforcement.

- Claude Code: `.claude/settings.json` connects it.
- Codex: `.codex/hooks.json` connects it. It finds the project from the folder Codex runs in, so
  it needs no git repository. Codex runs a hook only after a person trusts it. Run
  `/hooks` in the Codex CLI once, and again after each edit to the script. An untrusted hook does
  not run and gives no message.
- OpenCode has no stop hook. `.opencode/plugins/keep-going.js` answers `session.idle` with the
  engine's decision as a new prompt. That needs a live OpenCode process: the TUI or
  `opencode serve`. A one-shot `opencode run` exits before the pushed turn can start.
- Cursor: `.cursor/hooks.json` connects `cursor-agent`, with at most 5 pushes in a row. A
  `cursor-agent -p` run fires no stop hook.
- Git runs the hooks in `.githooks/` after `core.hooksPath` names that folder.
- The one-line "Waiting on <what>" message shows under Claude Code, and under Codex for a wait.
  Cursor and OpenCode do not show it.

## Hill-climb goals

A milestone can carry a `target:` block with a score command and a threshold. While the target is
not met, `next` returns `climb`: make one change, then run `./factory target run <milestone>`.
A regression, a plateau, the run cap or a changed target stops the climb and asks the
user. Do not change the threshold or the score command yourself. `factory help target` has the
format.

## The brief and the size of the product

`.factory/brief.md` keeps the user's request in the user's words, one need for each line:

```
R1. <a line of the request, in the user's words>
R2. <the next need>
```

`./factory brief set "<text>"` or `--file <path>` writes it, and `./factory brief` prints each line
with the tickets that serve it. Each ticket names its lines with `serves: [R1, R3]`, or
`serves: outside` for work the brief does not ask for. `./factory brief outside` lists the open
tickets that serve no line. They wait for the user's yes, asked in one batch. The user decides.
The list refuses nothing. `outside` always means not yet agreed. `next` gives the tickets that
serve the brief first. When only outside work is left, `next` returns `ask`: record the question
with `./factory ticket wait <id> "<question>" --needs direction --yes "<what you build>" --context "<what the work is, why it matters>" --recommend "<yes or no> - <why>"`. The user's yes makes the brief grow. `./factory brief add
"<the user's words>"` prints the new line. `./factory ticket serves <id> <line>` points the ticket
at it. `./factory ticket wait <id> --clear` ends the wait.

`./factory size` counts the tracked lines of the product and the lines added and removed since
the goal started. The report has the same line. A `size: <command>` line in `.factory/config` adds
the project's own numbers, one `name: number` line each. It runs for 30 s at most.
`./factory verify ids` finds the ticket and decision ids of this board in product text. It reads
`README*`, `docs/`, the paths of a `product-text:` line in `.factory/config`, and the string
literals of tracked source code. A comment, a test name and a test folder can keep an id.
A shrink goal is a milestone target:

```
target:
  command: ./factory size --number
  threshold: 30000
  direction: down
```

The tests stay green on each change that the climb makes. A smaller count with a red test is not
progress.

## What does not belong in the repo

Clean code with waste around it is still waste. Put each kind in its place:

| Kind | Where it goes |
|---|---|
| Content that is not product: transcripts, research, course notes | The place that `.factory/project.md` names, outside the product repo |
| A board id in text for a user or a model: help, errors, tool descriptions, docs | Words the reader knows. An id can stay in a comment or a commit |
| A hand copy of a file or a folder | One source. Import it, link it, or let a script copy it at build time |
| Tool output: logs, reports, coverage, builds | `.gitignore`. Proof for a ticket goes in `.factory/artifacts/` and gets a link |
| A one-off script after its use | Delete it. Keep the command in the ticket |
| A file over 1,500 lines | Split it by purpose |
| A template leftover: the harness README, an example file | Replace it with the product's own, or delete it |

`./factory size --waste` lists each kind with a count and a size, and judges nothing.
`./factory size --clean` shows what it removes: the old update backups, the dead scratch, and
the old proof files that git does not track and nothing links to. `--yes` removes them. It never
removes a tracked file and never untracks one. A file added with `git add -f` can be intended:
untrack one by hand with `git rm --cached <path>`. A link to a proof file or to its folder in a
ticket, a milestone, the memory or a plan keeps the file. A `waste: <command>` line in
`.factory/config` adds the project's own checks, such as knip or vulture. The report has one
Waste line. A plain `next` says it one time for each goal, and proposes a clean-up ticket when a
milestone is complete.

## Statuses

```
todo  ->  in-progress  ->  in-review  ->  done
```

- `todo` - agreed but not started, including what is still being discussed
- `in-progress` - being built right now
- `in-review` - built, checks green, committed, and under review: a second reading against the
  ticket, browser QA where it is user facing
- `done` - checked. The report of the goal tells the user, with `./factory report`
  A move to done prints `Ready to try: <feature> - <where>` when the feature map of
  `.factory/verify.md` has an entry whose tickets are now all done. Tell the user that line at
  once, with the steps to try it. `./factory status` lists the newest ready features.

Two lanes sit off that flow, and `next` returns neither:

- `blocked` - real work, waiting on something outside this board. Still counts as open.
- `cancelled` - no longer wanted. Write why in the ticket, because the file is the record of the
  decision, which is why it is cancelled and not deleted. It counts as neither open nor done.

A ticket also carries an `owner`, `agent` by default. `./factory ticket own <id> <who>` hands it to
a person, and `next` walks past it from then on. `next --as <who>` is how that person gets it back.
A person's ticket never blocks a milestone.

A session is recorded separately. `ticket move <id> in-progress` writes the session running the
command into the ticket's `session:` field - `FACTORY_SESSION`, or `CLAUDE_CODE_SESSION_ID` under
Claude Code - and a move to `todo` clears it. A plain `next` of a session holds the ticket that
it hands out. A second session that asks gets other work. `next --session <id>` walks past a
ticket another session holds and returns free work. The stop hook passes its own session id. The
ticket still counts for its milestone.

A move of a ticket that a live other session holds exits 2 and names the holder. Leave the ticket
with that session. To take it over on purpose, add `--take`. The old holder hears it at its next
command. `./factory ticket release <id>` gives back a ticket that you left. A child agent
with its parent's id in the environment moves the tickets of its parent. A person or the app
passes a name with `--as <name>`. A command with no session id and no name is a person, and a
person can move each ticket. Claims and heartbeats are in the git folder of the repository.
Each worktree shares that folder, so a claim in one worktree holds in the others too.

Each factory command writes a heartbeat for its session. A session that works for over 30
minutes with no Bash call, edit or factory command can lose its ticket. A session with no
heartbeat for 30 minutes holds nothing: `next` returns its ticket as free work and says whose it
was. `./factory status` shows when each session last ran a command. Under Claude Code, each Bash
call and each file edit also refreshes it. Under Codex, each stop also refreshes it. OpenCode
commands carry no session id, so OpenCode never holds a ticket.
A session that hits its usage limit does not wait 30 minutes. `./factory session limited` frees its
tickets at once and writes a `## Hand-off` section into each: the time, the reset time, a note and the
changed files. The Claude Code and Codex hooks run it for you. `next` returns a freed ticket to another
session with the note as `handoff`. Read the note, then take the ticket with `ticket move <id>
in-progress`. When the limited session runs again, it does not take the ticket back. It takes
other free work.

You move a ticket the whole way, `done` included. Nobody moves it for you, and nothing sits waiting
for a human to bless it. The one exception is a ticket that needs the user - a review gate before the
handoff, or a `ticket wait` after it: that one parks where it stands until the user answers,
and `next` walks past it.

Move a ticket when its real state changes, not when you start thinking about it. The folder is the
status, so a ticket file carries no `status:` field and there is nothing to keep in sync.

## Writing a ticket

Keep a ticket short enough to read in full and specific enough to act on. Every ticket answers two
things: what has to become true, and how you will know it did.

A ticket is a vertical slice: it crosses every layer it needs and ends in something a person can see
or run. Never cut a feature into layer tickets - data, then API, then UI - because the feedback
only arrives at the last one. Cut it into thin paths through all the layers, the first one the
thinnest, and widen from there.

Before you write or edit a ticket or a milestone, read [`FORMATS.md`](FORMATS.md) in this folder for
the file anatomy, the id scheme, and the milestone format.

An owner reads the ticket cold. Write the title in product words, not a file name, a code or an
id. Write "## For whom and why" in one or two sentences, and "## How to try it": a link or a screen
name, then numbered steps. The move to in-review or done refuses a new ticket that still has guide
text, an empty "How to try it", or a proof file that is not on the disk. `./factory show <id>
--short` prints what the owner reads.

**Done when:** someone who was not in the conversation could pick the ticket up.

## A repeated correction becomes a check

When the user corrects the same mistake a second time, add a check that fails on that mistake: a
test, a lint rule, or a script in the checks of `.factory/project.md`. Prove that it fails on the
old state, then make it pass. Add a row to `## Rules and their checks` in `.factory/project.md`:
the rule, the check, the date. When the check covers a text rule of `project.md`, remove the text
rule. A rule with a check holds. A rule in text only is often ignored.

## Project skills: what this project taught you

A project skill is a folder under `.claude/skills/` that this project's own agent wrote, with
frontmatter `scope: project`, `learned-from: F012, F019` and a one-line `menu`. Write one at
`done` when the ticket repeated a procedure from another ticket here or recovered from a dead
end. The body is the lesson - the working path, the trap, the command - never a log of the ticket.
One procedure, at most 40 lines, steps and not facts. A lesson that is only a fact goes to
`.factory/memory.md` with `./factory memory add`. When a learned skill grows past one procedure,
split it.
The move to `done` renders it into the agreement under "Skills this project learned";
`./factory skills sync` does the same by hand, and `./factory skills list` shows `learned` rows.
`update` and `uninstall` never touch a project skill.

## Memory: the index and the entries

`.factory/memory.md` has two parts. `## Index` is generated, one line per decision that is
still true, and it is all a session reads at the start. `## Entries` holds each live decision in
full, dated, under `### D012 - <date> - <title>`. An older project can end with a
`# Try it yourself` section: move its lines into `.factory/verify.md`, then delete the section.
A superseded or retired entry moves to `.factory/memory-archive.md`, with every word. The
commands:

```
./factory memory add "<title>" "<the decision and why>"      write a decision
./factory memory supersede D012 "<title>" "<text>"           replace D012 with a new one
./factory memory retire D012 "<why>"                          D012 is no longer true
./factory memory show D012                                    open one entry
./factory memory list                                         the index
./factory memory index                                        rebuild the index
```

`add` warns from 100 index lines and always writes. The index target is 120 lines. Free a line with `supersede` for a decision
that a new one on the same topic replaces, or with `retire` for one that is no longer true. Do
not merge unrelated decisions to free a line. `supersede` and `retire` print each open ticket and
each open question that names the old decision id. Check each one, and cancel or update it.

### What to save, and what not

Save:

- a correction of the user, on the second time (`--type correction`)
- a preference of the user (`--type preference`)
- a decision that the code does not show (`--type decision`, the default)
- a rule that a test proved (`--type rule`)
- a pointer to outside information (`--type pointer`)

Do not save:

- what the code or git records
- release notes
- one-time state
- a single case: save the rule
- a procedure with steps: that is a skill

### Type, check date and age

```
./factory memory add "<title>" "<text>" --type rule                 the kind of fact
./factory memory add "<title>" "<text>" --check-on 2027-03-01       a fact that can go out of date
```

The index line of each type other than `decision` ends with `[<type>]`. `add` warns when a live
line has a similar title and names its id. It still writes: open the named line, then keep one
of the two with `supersede` or `retire`. `show` records the date of use. `list` marks a line that
is at or past its check date, and a line that no session opened for 30 days. The limit warning
names at most 5 such lines as candidates to leave. The CLI only names them. Open each one, and
retire it only when it is no longer true.

`add` and `supersede` list the open tickets that name the main words of the new title. A decision
that removes something cancels the tickets that build it. Cancel or change each listed ticket
before other work, with the reason in the ticket. After a compaction the
recovery hook injects the index, never the file.

## What `next` returns

The CLI reports the state of the board and hands back an instruction. It never reads your source,
never guesses what your project is, and has no opinion baked into it: the judging is yours.

Plain `next` also resumes: it clears a pause set by `./factory pause` and reports `resumed: true`
when it did, with `pausedBy` when a session set the pause. Only the session that set the pause, or
a person's own shell, resumes it this way. `goal continue` also clears the pause. It also clears this session's `goal done`
marker, because asking for work starts the next goal. `next --peek` is the read-only form - use it
to look at the board without resuming.

`./factory goal done "<what you finished>"` is how a session ends a goal while the board still
holds another goal's work: the stop hook lets that session go, and only that session. The CLI
refuses it while a milestone of the goal still has work this session can build. When the user says
"cont" or "continue", run `./factory goal continue`: the goal is then every active milestone.
It also clears this session's `goal done` marker, so the stop hook pushes again.
`pause` is the user's stop and silences every session, so it is never an answer to a push.

`next` scans the ticket folders, skips anything whose `blocked-by` is not all in `done/`, and
returns the first item that is left. Order is status rank, then id:

1. `in-progress` first: a ticket you already started gets finished before you begin a new one.
2. Then `in-review`, then `todo`. Built work gets verified and closed before anything new starts.

Milestones do not affect the order. The id breaks a tie, compared as text: a B or a C ticket
comes before an F ticket.

```json
{
  "action": "implement",
  "item": "F003",
  "title": "Password reset flow",
  "path": ".factory/tickets/todo/F003-password-reset-flow.md",
  "milestone": "M1",
  "status": "todo",
  "reason": "F001 and F002 are in done/; F003 is the next unblocked item in M1."
}
```

Every result also carries `open` and `done` counts for the board and a `command` field with the
exact command to run next. `stalled: true` appears when `next` has returned the same item three
times with nothing moving on the board - finish it, or say what blocks it.

`action` is one of three:

- **`implement`** - work to do. Take it when it belongs to the session goal.
- **`plan`** - there is no open work. This is not a reason to stop. Read the `hint`: on an empty
  board it tells you to check whether this project already records work or decisions somewhere
  other than `.factory/tickets/`, because an empty board in an existing project usually means the backlog is
  still sitting elsewhere. If it is, bring it in with the `adopt` skill before planning anything
  new. If it is not, agree the work with the user and write the tickets.
- **`stop`** - open work exists but every path is blocked. Say which blocker, and why it is stuck.

Two reminders can come with a result. `firstSlice` names a milestone with no done ticket and an
empty `Runs end to end:` line. `readme` says that a milestone is complete and the project root
has no product README: write `README.md` then. Say what the product is, how to install it, how
to run it, how to test it, and its limits. The harness writes no README into a project.

`plan` and `stop` carry `item: null` and the same `reason` and `hint` fields.

Read `reason` and sanity-check it against the folders rather than obeying it blindly.
