# Audit: the agreement and the skills as text an agent must obey

Date: 2026-11-10. Harness version: 30 (`madhoob-harness/bin/factory.mjs:1721`).
Scope: `templates/basic/AGENTS.md` (called T below), the 16 skill folders in
`templates/basic/.claude/skills/`, the scaffold in `templates/basic/.factory/`, the root copy and
the `madhoobing-harness-ui/` copy.

Method: I read each file. I made a new project in a temp folder with `factory create`, ran each
named command there, and ran the hooks with test payloads. I deleted the temp folder after. I
edited nothing in the repo. I did not run the test suite.

Line numbers `T:n` point to `madhoob-harness/templates/basic/AGENTS.md`. Skill lines point to
`madhoob-harness/templates/basic/.claude/skills/<name>/SKILL.md`.

Side effect to know: the read-only CLI calls I ran in the root and in `madhoobing-harness-ui/`
(`skills list`, `update --dry-run`, `help`) can write a heartbeat file under `.factory/state/`.
That folder is gitignored. `git status` stayed clean.

---

## Critical

None found.

## High

### H1 - The UI copy names commands that its own CLI does not have
`madhoobing-harness-ui/AGENTS.md` carries most of the version 30 text. Its vendored CLI is
version 23 (`madhoobing-harness-ui/.factory/version` = 23, `cli.mjs:1583`).

Evidence, run in `madhoobing-harness-ui/`:

```
slot list               => error: no command 'slot'
target show             => error: no command 'target'
session limited         => error: no command 'limited'
memory retire           => error: memory takes: add, supersede, show, list, index, migrate
verify run --heavy true => error: unknown flag --heavy
```

The UI agreement names each of them: line 118 `./factory slot take --as <name>`, line 190
`./factory target run <milestone>`, line 264 `./factory verify run --heavy`, line 297
`./factory memory retire`. Lines 10, 244 and 263 name `.factory/project.md`, which does not exist
there. Line 119 names the `parallel-agents` skill, which is not installed there.

The UI copy also has `## Review gates` on (lines 321-326: stop before a push). The root copy has
no gates. A root session that reads files under `madhoobing-harness-ui/` can load the nested
`CLAUDE.md` and then holds two agreements that disagree. I did not test the nested load live.

Fix: run `node madhoob-harness/bin/factory.mjs update madhoobing-harness-ui`, then
`./factory skills disable review-gates` there if the gates are not wanted. The learned skill
`harness-rollout` has the procedure for a kept agreement.

### H2 - No rule says when "after the handoff line" ends
- T:94-96: "Before the handoff line, the user is at the keyboard. ... After the handoff line, the
  user is gone. Do not stop to ask."
- T:178-179: "All other work starts at step 2. It still opens with the handoff line".
- T:116-117: "When a request has several meanings, show all of them and let the user choose."

Each task prints the line, also a one-line fix. After the first task of a session, the agent is
"after the handoff line" for good. The user returns with a second request, and T:94 and T:96
both seem to apply. T:116 can then never run.

The hook has the same permanent reading. `cloud-guard.mjs` scans the whole transcript for the
line (`handedOff()`), and then denies `pkill`, `killall` and each `guard:` pattern for the rest
of the session.

Fix, add to "Questions and defaults" after T:96:
"The handoff holds for one goal. A new message from the user starts a new goal, and the user is
at the keyboard again until the next handoff line. Do not print the handoff line for a question
or a read-only request."

### H3 - `./factory skills enable <name>` fails inside a project
Evidence, in the temp project:

```
$ ./factory skills enable judge
error: .factory/cli.mjs has no copy of the skills to install from
try: run factory skills enable from the harness, or reopen this project in the app
[rc=2]
```

The text tells the agent to run it:
- grill:62-63: "the `judge` skill with a rubric (turn it on with `./factory skills enable judge`)"
- review-gates:61: "`./factory skills enable review-gates` installs it"
- T:323-324: "`./factory skills list` shows what is on and off, and enable/disable rewrites it."

`factory help skills` says the truth: "from a project's vendored CLI only list and disable work."

Fix in grill:62-63: "the `judge` skill with a rubric. `./factory skills enable` does not work
from a project. Ask the user to turn it on from the harness or the app." Use the same sentence in
review-gates:61. In T:324 write "disable rewrites it; enable needs the harness or the app".

### H4 - browser-qa gives each parallel agent the same slot
- browser-qa:31: "take a slot with `./factory slot take`."
- T:128-129: "give each one a slot with `./factory slot take --as <name>`. Put the number in its
  brief".
- `factory help slot`: "Without --as the name is main. Asked again by the same session and name,
  take returns the same slot."

Evidence: `./factory slot take --as builder-1` gave slot 1, `--as builder-2` gave slot 2, and a
plain `./factory slot take` gave "slot 3 (main)". A second plain call returns 3 again.

Under Claude Code a subagent runs with the session id of its parent. I did not test that live;
the Bash hook payload I sent with an `agent_id` wrote the parent heartbeat. Two subagents that
obey browser-qa:31 get the `main` slot, not the number in their brief, and use the same ports.

Fix in browser-qa:31: "use the slot number in your brief. With no number in the brief, take one
under your own name: `./factory slot take --as <your-name>`."

---

## Medium

### M1 - A correct wait can lose the ticket
- T:54-58: a session with no heartbeat for 30 minutes loses its ticket. "Under Claude Code, each
  Bash call also refreshes it."
- T:138: "Do not use sleep loops, repeated status checks".
- T:143-144: a background shell gets 30 minutes and a subagent gets 60 minutes.
- T:278: "Start a heavy check in the background, with a timeout."

Evidence: I set the heartbeat 40 minutes back and ran the Claude stop hook. The heartbeat did not
move (`claude.mjs` does not call `beat`; `codex.mjs` and `cursor.mjs` do). A Bash call through
`cloud-guard.mjs` moved it. At 31 minutes `next` from another session returned the ticket; at 29
minutes it did not.

An agent that waits 30 minutes for a heavy check or a subagent that runs no Bash loses the
ticket while it obeys T:138.

Fix: call `beat()` in `claude.mjs` on each stop, as the other two adapters do. Or add after
T:58: "While you wait for a job longer than 20 minutes, run `./factory status` one time to keep
the ticket."

### M2 - `deploy: staging` has three readings, and no code reads it
- T:88-89: "When `.factory/config` has `deploy: staging`, you can deploy to the staging of this
  project, and to nothing else."
- `.factory/config` comment: "names the one environment an agent may deploy to unasked."
- harness-cli:144-148: "A user request or ticket must authorize the deployment target."
- T:239-240: "Do not ... deploy ... unless the current ticket requires it."

"Unasked" and "a ticket must authorize" cannot both hold. "And to nothing else" also forbids a
production deploy that a ticket requires. `grep "deploy:"` finds no reader in `factory.mjs` or
the hooks; `cloud-guard.mjs` refuses a stage named `prod` or `production` with or without the
key.

Fix T:88-89: "`deploy: staging` in `.factory/config` does not grant a deploy. A ticket must
require it. The key names the one environment such a ticket can deploy to without a new
question." Change the config comment and harness-cli:144 to the same words.

### M3 - "push" has two meanings, and no line allows or forbids `git push`
Stop-hook push: T:33 "at most 5 pushes in a row", T:78 "Never run it to end a push", T:143 "the
stop hook pushes again". Git push: T:216 "before a push", T:280 "a push", T:320 "Never commit or
push the file."

No line says if the agent can run `git push`. review-gates:60-61 says of the default state: "a
new project has no gates, and the agent pushes, deploys and decides without stopping." T:239-240
says do not deploy unless the ticket requires it.

Fix: call the hook action "nudge" in T:33, T:78 and T:143 (the CLI help already says "keep-going
nudge"). Add to "External state": "A `git push` to the remote of this project is permitted after
its checks are green, unless the user said no." Or the opposite, as the owner decides. Delete
"and the agent pushes, deploys and decides without stopping" from review-gates:60-61.

### M4 - "handoff" has two meanings and is used before its definition
- T:86-87 and T:94 use "the handoff line". T:184 defines it, 90 lines later.
- T:61: "writes a `## Hand-off` note into each ticket" is a different thing: a ticket freed at
  a usage limit.

Fix: define at first use, T:86: "print the handoff line (`Grilling done. Moving to
implementing.`)". Rename the ticket section in prose to "the limit note" ("writes a limit note
under `## Hand-off`").

### M5 - "boundary" has two definitions
- T:216: "a boundary: a milestone end, before a push, or a high-risk ticket."
- T:280: "a boundary: a push, a milestone end or a finished feature."
- T:192: "a risk boundary". security-check:14 uses "trust boundary".

Fix T:280: "Run the full suite only at a milestone end, before a push, or when a feature is
finished." Keep the word "boundary" for T:216 only. T:192: "at a boundary".

### M6 - "the orchestrator rules" is not defined
T:121: "A spawned subagent does not follow the orchestrator rules." A subagent also reads
`AGENTS.md`. The text does not say which sections stay in force for it: "Test your work", "Git
commits", "Surgical changes", the board moves.

Fix T:121-122: "A spawned subagent follows this agreement, with these exceptions: it does not
run `./factory next`, move tickets, spawn agents or ask the user, unless its brief says to. It
does its brief and reports."

### M7 - T:127 has two readings
"The user authorizes delegation for independent work." It can mean "you have permission" or "the
user must give permission". verify:43 reads it as the first: "AGENTS.md pre-authorises this".

Fix: "You have standing permission to delegate independent work. Do not ask for it."

### M8 - A bent limit after the handoff has no rule
- T:99: "Bending a stated limit, budget or rule is always a question, never a default."
- T:96: "After the handoff line ... Do not stop to ask."
- T:102: "Record a wait only for a ticket whose 'Done when' cannot pass without the answer."

A limit that is not a "Done when" blocker fits none of the three after the handoff.

Fix, append to T:99: "After the handoff, keep the limit and record the question with
`./factory ticket wait`."

### M9 - Skills have no place in "Instruction priority"
T:11-16 lists six sources. A skill is none of them. M13, M14, M15 and M19 below are live
skill-against-agreement conflicts with no rule to settle them.

Fix, add after T:16: "A skill gives the method for one kind of work. When a skill and this
agreement disagree, this agreement wins."

### M10 - Nothing makes a session read the memory Index
T:304: "an Index that a session reads at the start" is a description, not an instruction.
`context-recovery.mjs` injects the Index only after a compaction (`settings.json`: `SessionStart`
matcher `compact`). T:14 puts memory at priority 4, so an agent that never read it cannot obey
it.

Fix T:41: "Run `./factory help` and `./factory memory list` before your first call in each
session."

### M11 - security-check names a skill the harness retired
security-check:104: "The `secrets` skill has how to use a credential without ever reading it."
`factory.mjs:928-941` lists `secrets` under `RETIRED` since 2026-08-28. No such folder exists.

Fix: "`.factory/credentials.md` holds a credential the user gave. Read it only to use it, and
never print it."

### M12 - Three false statements in harness-cli
1. harness-cli:285: "`action` is one of three". `factory help next` names four; `climb` is
   missing here.
2. harness-cli:281: "a `command` field with the exact command to run next". Real output:
   `"command": "next"` and `"hint": "./factory ticket move B001 in-progress"`. The field is
   `hint` (line 97 says so).
3. harness-cli:267 and FORMATS.md:103: "Ids (creation order) break the ties." I created F001
   first and B001 second; `next` returned B001. The order is alphabetical by id.

Fix: (1) "one of four", and add the `climb` bullet. (2) "a `hint` field with the exact command".
(3) "The id breaks the ties, by letter then number: B, C, F."

### M13 - The verify receipt commit breaks the commit rule
- T:111: "Start the commit subject with the ticket id."
- verify:142 and the CLI output of `verify run`: `git commit -m "Record verification receipt"`.

Evidence: that commit prints "commit-msg: no ticket id ([BCF]000) in the message."

Fix in verify:142 and in the CLI hint: `git commit -m "<id> Record verification receipt"`.

### M14 - The plan-review poll against the job timeout rule
- plan-review:102-103: "Leave it running; never kill it. Run it in the foreground unless your
  harness has a tracked background job".
- T:141-144: each background job has a timeout; past it the hook says "If it hangs, stop it".

Claude Code ends a foreground command after 10 minutes at most. As a background shell the poll
passes 30 minutes while the user reads, and the hook then tells the agent to check it (test 4 in
my run: "Background job sleep has run past its timeout of 30 min").

Fix in plan-review:102: "The poll waits on the user. When the stop hook reports it past its
timeout, leave it running and end the turn."

### M15 - Is blind verification at a milestone end required?
- T:216: "Blind verification runs at a boundary: a milestone end, before a push".
- harness-cli:39-41: "Whether you verify here, or did it earlier at a ticket that carried more
  risk, is your call."
- T:218: "The harness reminds you at a boundary. It does not force you."

Fix harness-cli:39-41: "Run blind verification here, per AGENTS.md 'How much verification'.
Then continue."

### M16 - unslop and simple-english both own "docs"
- "How you write" (simple-english:15-16): STE "covers tickets, memory lines, commit messages,
  docs".
- "Unslop" (unslop:12): "Copy an audience will read - pages, docs, posts, product text - gets
  the `unslop` pass".
- unslop:58-61: "Vary the rhythm", "Allow imperfection", "Use first person". STE forbids each.

Only projects with unslop on see this; the root project has it on.

Fix unslop:12 and :24: replace "docs" with "marketing pages". Add: "Technical docs stay in
Simplified Technical English."

### M17 - The runtime text is behind the hooks
- T:60: "The hooks of Claude Code and Codex run `./factory session limited`". `cursor.mjs` runs
  it also, on each `error` status.
- T:55-56 names Claude Code and Codex for the heartbeat. Cursor refreshes it on each shell call
  and each stop.
- T:33: "at most 5 pushes in a row". `cursor.mjs`: `MAX_CONTINUATIONS = LOOP_LIMIT - 1` = 4
  pushes, then one hand-back.
- T:87-88: "The Claude Code hooks refuse direct questions and dangerous commands there" (cloud).
  `cloud-guard.mjs` also refuses `pkill`, `killall` and each `guard:` pattern in local mode
  after the handoff line. The `guard:` key is in no doc: not in `.factory/config`, not in
  `factory help`, not in T.

Fix: add Cursor to T:55-56 and T:60. T:33: "at most 4 nudges, then one hand-back". Add to T:88:
"In local mode after the handoff line, they refuse a kill by process name and each `guard:`
pattern in `.factory/config`." Add `guard:` to the config comment.

### M18 - "approved ticket" has no mark on the board
T:190: "An approved ticket that is clear is already a plan." harness-cli:156: "`todo` - agreed
but not started, including what is still being discussed". A `todo` ticket can be approved or
under discussion, and nothing in the file says which. `next` and `goal continue` hand out both.

Fix harness-cli:156: "`todo` - agreed but not started. Work under discussion is not a ticket
yet: keep it in the plan page."

### M19 - security-check against "Unrelated defects"
- security-check:128: "File each fix as a ticket rather than doing it inline, unless the user
  asks otherwise".
- T:289-290: a defect gets a fix when "it is an immediate security risk".

Fix security-check:128: "File each fix as a ticket. Fix an immediate risk now, for example a
live secret in the repository, and say so."

### M20 - The root project is behind its own version 30
`.factory/version` is 30 and `.factory/cli.mjs` equals `bin/factory.mjs`. But
`node madhoob-harness/bin/factory.mjs update --dry-run .` reports that it would add
`.claude/skills/red-team-review`, `.claude/agents/red-team-reviewer.md` and the link
`.agents/skills -> ../.claude/skills`. Without that link Codex lists no harness skill here
(`factory help update`).

Two root skills are in no list: `lavish` and `writing-for-agents`. They have no `harness: true`
and no `scope: project`, so `skills list` and `AGENTS.md` omit them. `lavish` covers the same
work as `plan-review` (both drive `lavish-axi` for plans and comparisons) with a broader trigger.

Fix: run the update. Delete `lavish`, or give it `scope: project` and a `menu`, and make its
description point to `plan-review`.

---

## Low

- **L1** T:3 "`factory update` replaces this file." `factory help update`: an edited agreement
  is "reported as kept-yours and never overwritten". Fix: "replaces this file when you did not
  edit it".
- **L2** T:38-39 "It runs checks only for `./factory verify run`." `target run` also runs the
  score command. Fix: add "and `./factory target run`".
- **L3** T:41-42 "the location of each path". `factory help` omits `project.md`,
  `credentials.md`, `state/`, `progress.md`, `memory-archive.md`, and the `cancelled` and
  `blocked` folders.
- **L4** T:48 "every active milestone" is not defined. The CLI means "each milestone with open
  work". Use those words.
- **L5** T:13 "The active ticket" and T:239 "the current ticket": two words, one thing.
- **L6** "live" has four meanings: T:31 process, T:51 session, T:68 "live on <environment>",
  T:304 decision.
- **L7** "ships" is not defined: T:165, T:211, T:260. T:211 "before it ships" can mean `done`,
  a push or a deploy. Fix T:211: "before the ticket moves to `done`".
- **L8** T:124 "One agent builds one ticket of about one hour." A size rule for tickets or a
  time limit for agents? Fix: "Give one agent one ticket. Size a ticket at about one hour."
- **L9** Dead references when the gates are off: T:232 "with or without the review gates",
  harness-cli:189 "a review gate before the handoff". The clause "when this list carries them"
  in the skills region is also dead: `skills disable grill` answers "cannot be turned off".
- **L10** T:136 "give a short progress update" against T:73-74 "Do not repeat that status in
  your reply."
- **L11** FORMATS.md:31-38 ticket example lacks `session:`; :83-86 milestone example lacks
  `requires:` and `target:`. The scaffold writes `session:` and `requires: []`.
  harness-cli:12 "it does not gate you" against `goal done is refused` (seen, rc=2).
- **L12** design-mock:41 fixed port 4300 ignores the slot rule. design-mock:88 asks for
  agreement on the mock, and plan-review:54 says "One stop, not two".
- **L13** Stop-hook text (`engine.mjs:386`): "Stop only when the goal is verified". T:216 limits
  blind verification to a boundary. Fix: "when the goal is complete".
- **L14** T:290 parks findings "in the milestone file". Work with no milestone has no rule in
  T; verify:102-103 has one (`M000-parked-findings.md`).
- **L15** T:296-297 "IPC, main, scaffold, storage and UI" is an Electron example in a template
  for every project.
- **L16** plan-review and simple-english both have `order: 2`. The name breaks the tie, so the
  list is stable.
- **L17** `skills list` prints learned rows with no space: "learned app-harness-bundlefrom
  C029".
- **L18** judge:19 puts reference images in `.factory/references/*.png`. `.gitignore` has
  `.factory/**/*.png`, so git does not keep them.
- **L19** A ticket taken back keeps its old `## Hand-off` note. A later `next` after a dead
  heartbeat then says "the last session stopped at its usage limit", which was not the cause.

---

## The 16 skill folders

| Skill | In AGENTS.md | Default | Frontmatter | Commands exist | Notes |
|---|---|---|---|---|---|
| grill | yes | on, locked | valid | `skills enable` fails (H3) | 9 semicolons |
| plan-review | yes | on, locked | valid | `lavish-axi` 0.1.96 on npm | M14 |
| simple-english | yes, plus "How you write" | on, locked | valid | `lint.mjs` runs | - |
| harness-cli | yes | on, locked | valid | all run | M12, M15, M18, L9, L11 |
| verify | yes | on, locked | valid | all run | M13 |
| frontend-design | yes | on, locked | valid | none | 12 contractions |
| browser-qa | yes | on, locked | valid | `@playwright/cli` 0.1.24 on npm | H4 |
| browser | yes | on, locked | valid | n/a | - |
| adopt | yes | on, locked | valid | all run | grep scans `node_modules` |
| design-mock | yes | on, locked | valid | n/a | L12 |
| security-check | yes | on, locked | valid | n/a | M11, M19 |
| parallel-agents | yes | on, locked | valid | all run | - |
| red-team-review | no, on purpose | on, locked | valid, no `menu` | n/a | user-only (`disable-model-invocation`) |
| review-gates | only when on | off, optional | valid | H3 | adds "## Review gates" |
| unslop | only when on | off, optional | valid | n/a | M16 |
| judge | only when on | off, optional | valid | `score.mjs` present, not run | L18 |

"Locked" means `skills disable <name>` answers "is part of the working agreement and cannot be
turned off" (tested for 8 of them).

Skills that cover the same work:
- `unslop` and `simple-english`: prose quality, with an overlap on "docs" (M16).
- `lavish` (root only) and `plan-review` (M20).
- `verify`, `red-team-review` and `judge`: each sends a fresh agent to judge work. The triggers
  differ (boundary, user only, target with rubric), so they do not collide.
- `browser` and plan-review step 4 both describe `.factory/state/browser.url`. plan-review
  points to `browser`, so it is a repeat, not a conflict.

---

## The three copies

Template against root `AGENTS.md`: the body is the same, line for line. The only differences
are in the skills region: the root has "## Unslop" and the `unslop` list entry (the skill is on
there), and "Skills this project learned". All intended. The shared skill files are
byte-identical (`diff -rq` reports only folders that exist on one side). The root hooks equal
the template hooks.

Unintended in the root: no `red-team-review`, no `.claude/agents/`, no `.agents/skills`, and
the two unlisted skills (M20).

Template against `madhoobing-harness-ui/AGENTS.md` (version 23, H1):
- no header lines 3-6 (`factory update` note and `@.factory/project.md`);
- "Codex and OpenCode read" with no Cursor, plus "Keep one copy of the project rules";
- no Cursor sentence in "Agent runtimes";
- no usage-limit paragraph (T:60-64);
- "## Review gates" on, with `review-gates` in the list; no `parallel-agents`, no `unslop`;
- skills `browser-qa`, `design-mock`, `grill` and `harness-cli` differ from the template;
  `judge`, `parallel-agents`, `red-team-review` and `unslop` are absent;
- hooks `claude.mjs`, `codex.mjs` and `engine.mjs` differ; `cursor.mjs` is absent.

---

## Size and cost

Roughly 4 bytes per token.

What a new Claude Code session loads in a new project, before any work:

| Item | Bytes | Tokens, about |
|---|---|---|
| `AGENTS.md`, rendered | 21,607 | 5,400 |
| `.factory/project.md` | 1,006 | 250 |
| `CLAUDE.md` | 148 | 40 |
| output style `simple-english.md` | 2,690 | 670 |
| 13 skill names and descriptions | 3,700 | 930 |
| Always loaded | 29,150 | 7,300 |
| `./factory help` (required, T:41) | 2,959 | 740 |
| `harness-cli` skill ("Use at the start of a session") | 17,316 | 4,330 |
| `FORMATS.md`, before the first ticket | 4,185 | 1,050 |
| Typical first-turn total | 53,600 | 13,400 |

Other costs: `factory help ticket` is 4,670 bytes. Each stop-hook nudge is about 1,100 bytes
and repeats four rules of T. The memory Index at its cap of 120 lines was 9,527 bytes in my
test. The root `AGENTS.md` is 23,095 bytes.

The largest sections of T: "The factory CLI" 3,668 bytes, "Subagents" 2,260, "Plan -> implement
-> verify pipeline" 1,693, "Decision tracking" 1,693, "Test your work" 1,585.

Passages that cost the most for the least effect:
1. T:26-35 "Agent runtimes", 1,092 bytes. It tells how each host connects its hook. The agent
   can act on one sentence only (T:34-35). The Codex `/hooks` step is for the user. Move the
   rest to the README.
2. T:54-64 heartbeat and usage limit, about 900 bytes. harness-cli:178-186 says the same,
   almost word for word. Keep three sentences in T.
3. T:81-89 work modes, about 800 bytes. harness-cli:112-128 repeats it. In local mode, the
   cloud half is unused.
4. T:301-310 memory commands. harness-cli:221-242 repeats them, and so does
   `factory help memory`.
5. harness-cli:130-148 "Unattended output and guards", about 1,400 bytes of JSON shapes that
   only a cloud bridge needs.

Rules that repeat:
- "Ask through Questions and defaults": T:92, T:118, T:168, grill:48, harness-cli:106.
- "A mock needs no approval": T:101, the skills region, grill:50-51, design-mock:3.
- "Full suite only at a boundary" and the heavy-check rules: T:273-282, browser-qa:34-39,
  parallel-agents:41-42, `project.md`.
- Proof before "done": T:244-245, T:258-259, T:260-261, T:167.
- "`pause` is the user's stop": T:76-79, harness-cli:259, `factory help pause`, each nudge.
- "cont means `goal continue`": T:47-48, harness-cli:256-258.
- The report bullets: T:67-69, harness-cli:76-84.

---

## Lint results

Command: `node .claude/skills/simple-english/lint.mjs <file>`. The root `lint.mjs` equals the
template one. The linter exits 1 when it finds something.

| File | Findings |
|---|---|
| `templates/basic/AGENTS.md` | 0 |
| new project `AGENTS.md` (rendered) | 2 trailing conditions, both in the skills region |
| root `AGENTS.md` | 4: 2 sentences over the limit (learned-skill lines), 2 trailing conditions |
| `madhoobing-harness-ui/AGENTS.md` | 7: 1 long sentence, 1 banned modal, 3 semicolons, 2 trailing conditions |
| `.factory/project.md` | 0 |
| output style `simple-english.md` | 26 (it quotes the banned words; expected) |
| judge, red-team-review, both briefs, `red-team-reviewer.md` | 0 |
| parallel-agents | 1 |
| unslop | 7 |
| FORMATS.md | 9 |
| adopt | 11 |
| browser | 11 |
| browser-qa | 13 |
| simple-english | 13 (it quotes the banned words) |
| review-gates | 15 |
| grill | 17 (9 semicolons) |
| plan-review | 18 |
| design-mock | 22 |
| security-check | 27 (18 long sentences) |
| verify | 33 (14 long sentences, 7 semicolons, 5 modals) |
| harness-cli | 45 (31 long sentences) |
| frontend-design | 55 (12 contractions; third-party text) |
| root `lavish` | 68 |
| root `writing-for-agents` | 64 |
| root learned skills (8) | 0 to 9 each |

The agreement passes. Most skills do not, though T says STE covers "docs". The modals that sit
in an instruction, where simple-english:63-64 says a model reads `should` as optional:
browser:29 "should look at", browser-qa:90 "should become a test", design-mock:86 "should see".

---

## Verified correct

Each line below was run or read in code.

- `./factory goal continue` and `goal done`: exist; `goal done` is refused while work remains.
- `./factory pause`; `next --peek` does not clear it; plain `next` reports `resumed: true`.
- `./factory ticket wait`: records the wait, `next` skips the ticket, warns when the text has no
  "- default:".
- `./factory slot take --as`, `slot free --as`, `slot list`: work as written.
- `./factory verify run --heavy`, `--scope`, `--label`: write the receipt; a red check gives
  exit 1.
- `./factory memory add`, `supersede`, `retire`, `show`, `list`: work; a retired entry moves to
  `memory-archive.md`.
- The index limit: a warning from 100 lines, a refusal at line 121 (cap 120).
- `./factory session limited`: frees the ticket, writes `## Hand-off`; `next` returns it to
  another session with `handoff`.
- `./factory target run` and `target show`; `factory help target` has the format.
- `./factory skills sync` and `skills list`: a `scope: project` skill appears under "Skills this
  project learned" with its tickets.
- `./factory agent start` and `agent list` exist. Neither T nor any skill names them.
- The 30-minute heartbeat: held at 29 minutes, free at 31.
- Each Bash call refreshes the heartbeat under Claude Code (`cloud-guard.mjs`), also in local
  mode.
- The wait line: "Waiting on your answer: B001 - Which color. No other action is needed."
- Background timeouts under Claude Code: 30 minutes for a shell with no timeout, 60 for a
  subagent. A subagent stop is never held.
- `.cursor/hooks.json` has `loop_limit: 5`. `.codex/hooks.json`,
  `.opencode/plugins/keep-going.js` and `.claude/settings.json` exist and connect the engine.
- The pre-commit hook refuses a staged `.factory/credentials.md` (exit 1). The file is in
  `.gitignore`.
- The commit-msg and pre-push hooks warn and never block.
- `.factory/project.md` has "## Checks" and "## Known red checks".
- `heavy:` in `.factory/config`, default 1.
- The handoff line has the same words in T:184, grill:76 and `cloud-guard.mjs`.
- The cloud refusal list in harness-cli:142-144 matches `cloud-guard.mjs`.
- The template and root agreement bodies are identical. Shared skills are byte-identical.
- Each of the 16 frontmatters parses and has `name`, `description` and `harness: true`.
- `lavish-axi` and `@playwright/cli` exist on npm.

Not tested: the hooks inside a live Codex, OpenCode or Cursor session; cloud mode end to end;
`judge/score.mjs`; the nested `CLAUDE.md` load in H1; the shared session id of a live subagent
in H4.
