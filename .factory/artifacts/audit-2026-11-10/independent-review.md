# Independent review of the harness and its repair plan

Date: 2026-11-11. Reviewer: an independent agent. Read-only in the repository. Experiments ran
in a temp folder.

Legend: **[V]** = verified by a command or by file:line. **[J]** = my judgment.

## 1. My own view, written before I opened any audit file

What I read: `madhoob-harness/README.md`, `templates/basic/AGENTS.md`, `./factory help` and
`help ticket` / `help verify`, `hooks/engine.mjs`, `claude.mjs`, `cloud-guard.mjs`,
`board-commit.mjs`, part of `verify-reminder.mjs`, and these parts of `bin/factory.mjs`:
session identity and heartbeat (1062-1115), locks (1270-1446), `cmdTicketMove` (3982-4138).
What I ran: `create` in a temp folder, then `next`, `milestone new`, `ticket new`, `ticket move`
from two sessions, `ticket wait`, `memory add`, `slot take`, `goal done`, and the Claude stop
hook with a hand-made payload.

### Is it a good harness?

[J] Yes, it is a good harness, and it is better than most. Its design comes from real failures,
not from theory. But it is heavy, its enforcement is uneven, and it has no proof that agents
obey it. The file model and the stop engine are strong. The concurrency model, the size of the
text an agent must read, and the update machinery are weak.

### The 5 strongest ideas

1. **Status is the folder.** A ticket has no status field, `next` is derived on each call, and
   git holds the history. Nothing can go out of sync. Each output carries the exact next command.
2. **One stop engine, thin host adapters.** The fuse resets only when the board moves. A note is
   said once. The pause belongs to the user. A subagent is never held. Each error fails open.
3. **An explicit model of "is the user here".** The handoff line, `ticket wait` with a named
   default, and "order and reversible choices are not questions". This removes most false stops.
4. **Verification by risk, with executed receipts.** `verify run` records the exit code, the
   revision and a hash of the worktree. A blind verifier never sees the plan. "Green only after
   exit code 0".
5. **Machine-level operations.** Heartbeats, usage-limit hand-off notes, slots, one heavy-check
   queue for all projects. Few harnesses think about ten sessions on one laptop.

### The 5 biggest weaknesses or risks

1. **Concurrency is advisory.** [V] Session B ran `ticket move C001 in-progress` on a ticket that
   live session A held. Result: exit 0, "this session holds it now (it was held by sessA)". An
   agent that follows the `next` hint does not see a refusal. [V] `withDirLock` (factory.mjs
   1282-1297) frees a lock by age: two waiters can each `rmdir` and `mkdir`, and a writer that
   holds the lock for more than 10 s loses it. [V] `tryHeavyLock` (1424-1435) swallows a failed
   `linkSync`, so a live lock can be deleted.
2. **The stop hook judges a proxy.** It asks "does the board have unblocked work", not "is this
   session's goal finished". [V] A question in prose got 6 pushes, then "spent". [V] One
   background task (a dev server) made each stop pass with two unstarted `todo` tickets, because
   `openWork` counts only `in-progress` and `in-review` (engine.mjs 270). `tookWork` is a regex
   over the transcript. Only Claude Code has the full set of hooks.
3. **Size.** [V] The CLI is one file of 6206 lines. The installed agreement is 21.6 KB, the
   `harness-cli` skill is 17 KB, and `help ticket` is one paragraph of about 900 words. The CLI
   carries hash tables of each earlier agreement and hook to make `update` safe. [V] The README
   is stale: it says the CLI never runs a check, 25 continuations, `.claude/hooks/keep-going.mjs`,
   and a layout without `.factory/`.
4. **No proof of obedience.** Most rules are prose. The tests check the CLI and the text. I saw
   no test that runs an agent against the agreement and scores what it does.
5. **Trust and security.** Hooks are tracked project files that run on each tool call with the
   user's rights. The command guard is a regex over a shell line. `credentials.md` is plain text
   that each agent and subagent can read. Ticket titles and wait text go into hook pushes word
   for word, so board text is a prompt-injection path.

### What I would fix first

1. Refuse a claim on a ticket that a live session holds, with an explicit `--takeover` flag.
2. Make the stop decision respect a question and count unstarted work behind a background task.
3. Fix the two lock functions (age-based takeover and the swallowed link).
4. Build 5 to 10 behavior evals before any change to the agreement text.
5. Cut the agreement to what each session needs, and move the rest into skills.

---

## 2. The repair plan, judged

Read after section 1 was saved: `.factory/plans/harness-audit.html`, `codebase-hygiene.html`,
and from the 8 reports the summaries and each critical and high finding (`cli.md`, `hooks.md`,
`update-rollout.md`, `tests.md` section 5, `design-review.md` sections 4 and 5). I did not read
`decisions-1.md` and `decisions-2.md` line by line. I checked D016, D021, D113 and D134 with
`./factory memory show`.

[J] The audits are good work. The proofs are real, the reports say what they did not test, and
most findings match what I found alone in section 1. The summary page is weaker than the
reports: it inflates severity, it changes some fixes, and it drops the best fix for the
question problem.

### 2a. The 8 findings that matter most

| # | Finding | Verdict | My evidence |
|---|---|---|---|
| 1 | Two sessions get one ticket (CLI-C1, H4) | **Confirmed.** Severity overstated: high, not critical. | [V] `next` gave the same `todo` ticket to sessA and sessB. `ticket move C001 in-progress` by sessB on sessA's live ticket: exit 0, `session: sessB` in the file. Code: factory.mjs 3993-4002 has no `sessionAlive` check. The result is double work, not lost data. |
| 2 | Update deletes project skill lines (UPD-C1) | **Confirmed.** | [V] I added a hand-written line for an existing skill folder inside the skills region. `skills disable unslop` printed "AGENTS.md rewritten" and the line was gone. Code: `writeRegion` 508-512 replaces all text between the markers. Note: the lines sit in a generated region. The true defect is that a skill folder with no `project:` stamp gets no line. |
| 3 | Heavy-lock race (CLI-H1) | **Confirmed. "Frequent" is overstated.** | [V] Dead holder plus 4 waiters at one moment: 6 of 25 rounds had two checks at one time. With 2 waiters: 0 of 15. The audit measured 42%. The race needs a dead holder and 3 or more waiters in the same instant. That is rare in daily use. Code: 1424-1435, the failed `linkSync` is dropped. |
| 4 | The stop hook pushes after a question (HOOK-H2) | **Confirmed, but the page describes it wrongly.** | [V] Prose question, `todo` work on the board: 6 blocks, then the spent note. But D021 does not say "a question is a full stop". [V] Its text: "The agent takes every other ticket first, and once the user's answer is the only thing left it asks and stops." So the push with other work on the board is the designed behavior. The real defects are two: the hook does not know the session goal (`next` is not goal-scoped, cmdNext 5495+), and a question that belongs to no ticket (a plan approval) has no place on the board. `hooks.md` H2 says this correctly. The page lost it. |
| 5 | A background task hides unstarted work (HOOK-H1) | **Confirmed.** | [V] Two `todo` tickets, payload with one `npm run dev` task: output was only "Waiting on background work... No other action is needed." Code: engine.mjs 241-278 returns before `next`; line 270 counts only in-progress and in-review. |
| 6 | No downgrade guard (UPD-H1) | **Confirmed.** | [V] A harness copy with `VERSION = "26"` ran `update` on a version 30 project: exit 0, `.factory/version -> 26`, the CLI replaced. `cmdUpdate` (3146+) has no version compare. |
| 7 | Release guards do not hold | **Confirmed by reading.** I did not run the 6 experiments. | [V] `test/template.lock` holds one line: the current version and hash. `template-lock.mjs` rewrites it at the same version. No `.github/` folder. `.githooks/pre-push` ends with `exit 0`. The CLI file is not in the template hash. |
| 8 | D016 "guidelines, not gates" is violated | **Confirmed, but the count is wrong.** | [V] Refusals in code: `goal done` (4636), `memory add` at the cap (5280), `cloud-guard` deny. `verify run` is not a refusal; it is a tool. D016 is stale on it ("verify removed"), which is a second matter. The page also missed refusals that exist: pre-commit on `credentials.md`, `refuseIfAmbiguous`, `cloud-question`, the heavy queue. D016 was never true as written. |

Other severity inflation: the page counts 5 critical. `update-rollout.md` itself labels UPD-C2,
C3 and C4 "critical (latent)" and says no real project has the case. [J] Honest count: 0 to 1
critical (UPD-C1, because `my-marketing` has no git), the rest high.

One wrong number on the page: the nested board has "7 old todo tickets". [V] It has 21 `todo`
files (B009-B017, C007-C011, F012-F018), 1 in review and 25 done.

### 2b. Is each fix sound?

**CLI-C1 / H4 / Q1 - refuse a takeover of a live session's ticket.** [J] Right direction, but
the design is not finished. Problems:

1. *Heartbeats lie in both directions.* [V] Under Claude Code the heartbeat comes from the Bash
   hook only (`cloud-guard.mjs` calls `beat`; `claude.mjs` does not). A session that edits and
   reads for 31 minutes with no Bash call is "dead" and loses its ticket. A session that left
   its ticket days ago but still runs Bash on other work is "alive" for ever. With a refusal,
   that second ticket is stuck: `next` walks past it and no agent is allowed to take it.
   Needed: a claim also goes stale when the *ticket* has no move and no commit for N hours, and
   `status` lists such claims.
2. *Alive but stuck.* A session that waits on the user for 2 hours is dead by heartbeat. B
   takes the ticket legally. A wakes up and continues. Only the H4 half (refuse A's later
   `move`) tells A. So H4 is the important half, and its message must say "B took this ticket
   at <time>, stop and run next".
3. *Identity breaks the guard.* [V] `sessionIdentity` (1068-1073) prefers `CODEX_SESSION_ID`
   over the Claude id. A Codex child inside a Claude session claims the ticket under its own id.
   The Claude orchestrator then moves it to in-review: refused, for 30 minutes after the child
   ended. A person in a terminal and the desktop app have no session id. The fix must state:
   no id = a person = always allowed; a parent may move its child's ticket.
4. *Worktrees.* [V] In a `git worktree`, `next` gave a ticket that a live session held in the
   main checkout. Heartbeats live in the ignored `.factory/state/` of each checkout. No guard
   in the plan can see a claim across worktrees. The audits do not mention worktrees. The git
   log of this repo has 5 "Merge branch 'worktree-agent-...'" commits, so worktrees are in use.
5. *`--force` as the printed way out.* Each CLI error names its next command. If the refusal
   prints the flag, an agent under push pressure uses it. The `next` action of the refusal
   must be `./factory next`. Name the flag `--takeover` and print it only in `help`.
6. *The soft claim in `next`* ("skips a ticket that another session got from next in the last
   minutes") is not needed. `cli.md` C1 says so: the board lock makes the two moves serial, so
   the refusal alone closes the race. Cut it. It adds state and a time constant.

**HOOK-H2 / Q2 - a question does not stop other work; the hook reads the board.** [J] The rule
is right and is not new (it is D021 and "Questions and defaults"). The fix on the page is
incomplete and has one dangerous part.

- *Can the hook tell, on 4 hosts?* It cannot detect a question. Only Claude Code has
  `AskUserQuestion`; prose detection is a guess. So reading the board is the only portable
  design. Good. But [V] `hooks.md` shows the hosts differ: only Claude sees background jobs,
  Cursor has a budget of 4, OpenCode has no session id, `cursor-agent -p` and `opencode run`
  fire no hook. And `hooks.md` section 7: no audit ran a live host. Every "on all 4 hosts"
  claim is a run of an adapter on a recorded payload.
- *The hole: a question with no ticket.* A plan that waits for approval, or the one batch of
  grill questions, belongs to no ticket. With unrelated `todo` tickets on the board the hook
  pushes, and it pushes toward work outside the goal or outside the approved plan. `goal done`
  is refused (open work), `pause` is forbidden. The agent has no legal exit. Six blocks in a
  row is real pressure to start building without approval. The page's fix does not close this.
  `hooks.md` H2 option (a) does: a session-level state, for example `./factory ask "<text>"`,
  that the engine allows on, shows to the user as the wait line, and that the next `next`
  clears. Take that fix. It is board state, so it works on each host.
- *Can it loop?* Yes, until HOOK-H3 is fixed: [V by reading] the board signature
  (engine.mjs 187-198) covers all sessions, so with 10 sessions the fuse resets all the time.
  H3 must land before or with H2.
- *"After the handoff line, a wait with a default is built with that default."* Unsound as
  written. The CLI cannot know the handoff: only a hook sees the transcript. A wait today
  means "cannot pass without the answer" (a credential, an account); such a wait has no usable
  default. The real defect is that one field holds two things. Simpler: a wait is hard and has
  no default. A choice with a usable default is not a wait: build it, record it with
  `memory add`, and list it in the report as "assumed, confirm". No new `next` state.
- The same 890-byte push 6 times (HOOK-M2): fix it in the same change. Full text once, then
  one line.

**HOOK-H1.** Sound. Prefer the report's second option too: the adapter passes only jobs that
end. Else a dev server gets a "past its timeout" push each 30 minutes for ever.

**CLI-H1 heavy lock.** The page says "use `withDirLock`". [V] `cli.md` M5 shows `withDirLock`
has the same class of race (two waiters both `rmdir` a stale lock, and release has no owner
check). So the page's fix moves the race. The report's fix (a short guard lock around the
recovery, read the text again inside it) is sound. Fix M5 in the same change. **CLI-H2**: the
page says "kill the group when the holder ends". A holder killed with SIGKILL runs nothing.
The report is right: write the group id into the lock and call the lock live while the group
has a live process.

**UPD-C1.** Works, but "keep each hand-written line" makes a generated region half manual.
More robust: render one line for each skill folder that is not a harness skill, from its own
frontmatter. One source of truth, no line to lose.

**UPD-C2, C3, C4, M1.** Each fix adds an ownership rule or one more hash table (C4: hashes for
skill files). The CLI already carries hash tables for hooks, agents, agreements and agreement
lines. [J] One general rule is simpler and stronger: `update` copies each file it replaces or
deletes to `.factory/state/update-backup/<version>/` first, and prints the list. Then no update
can lose content, also in cases nobody listed.

**UPD-H1.** Sound and urgent: the installed app has version 28 and 3 projects have 30. Do it
first.

**Q4 - memory cap as a warning.** Agree. A refused decision is a lost decision, and the cap
is full now, so the answers to Q0-Q11 cannot be recorded. Condition: `context-recovery` must
stop sending the whole index after each compaction ([V] `hooks.md`: 8.5 KB of 9.7 KB here).

**Q4 - limit the command guard to cloud mode.** Disagree. [V] The local list is 2 rules: a
kill by name, and the project's `guard:` lines. The comment names the real incident: "`pkill
-f` once closed Docker and Chrome". The plan also retires the cloud decisions because the
runner is gone (Q5). A guard limited to a mode nobody runs is a removed guard. Better: the two
local rules apply always, in both modes, with no handoff test. The user at the keyboard also
does not want Chrome killed. That also removes TEXT-H2 for the guard. D016 is no obstacle when
it is rewritten as: "no gate on a judgment of quality; refusals only to protect the harness's
own state and against harm that cannot be undone".
Also decide cloud mode itself. If it is dead, remove it (2 hooks, a paragraph, the outbox, the
keyword table). If it lives, its guard is thin: [V by reading] `nice pkill`, `bash -c "..."`,
`git push origin +main`, `git clean -fdx`, `find -delete`, `DELETE FROM` all pass.

**One release command (step 3).** Agree. It treats the symptom well. Add what makes the
symptom impossible: (1) the lock holds one line per version and includes the CLI hash (the
`tests.md` fix), (2) a GitHub Actions workflow that runs `npm test` - the repo has a GitHub
remote and no CI; a remote check is not a local gate, so D016 holds, (3) "behind" is decided
by content hash, not only by the number. `--check` in pre-push must warn, not block, or it is
one more gate.

**Remove the nested board (Q3).** Agree, with care. Keep the 25 done tickets as a record and
renumber what moves ([V] ids collide). Triage the 21 todo tickets first. Several are the
defects this audit found again: F015 "parallel agents need an owner lock", B012 "ticket titles
are written unescaped into yaml", B010 "validate ticket files, CRLF and malformed
frontmatter". [J] That is a finding by itself: known defects sat on a board no session read.
Also `findRoot` takes the nearest board on the way up; after the removal check that the root
board is found from that folder.

**Chrome off, one browser path (Q8, Q9).** Chrome off: fine, 1 minute, not a harness matter.
The new agreement line ("do not use other browser tools unless project.md names them"):
cut it. The page's own data says 0 Chrome calls and 246 `browser-qa` mentions, so no
problem exists, and the same plan says the agreement is too long. **agent-desktop out (Q10):**
agree, the reasons are sound. **Global skills (Q11):** useful, but it is the user's machine,
not the harness. Do not put it in the repair plan. One related fact: [V] in this repo each
template skill loads a second time as `madhoob-harness/templates/basic:<name>` (13 extra
entries in my own skill list).

### 2c. The order of work

[J] The order "safety, record, release, design" is wrong in 4 places, and the plan is too big.

1. **The record cannot wait.** The index is full (120 of 120). The answers to this page are
   decisions. Make the cap a warning, or retire the 37, before anything else.
2. **Two guards come before all code:** the downgrade guard, and a mirror-equality test with
   the stronger lock. Step 1 changes about 26 things in the CLI, the hooks and the skills. Each
   needs the manual hash and mirror steps that `tests.md` proved unsafe. Fix the release path
   first, then use it 26 times.
3. **Step 1 is 26 defects in one version.** Split it. 1a, what hurts in real use today: the
   claim guard, the three stop-hook defects, UPD-C1, the heavy lock, `credentials.md` in
   `board-commit` (HOOK-M7). 1b, the latent ones (UPD-C2 to C4, `slot --session`, the rest).
4. **Measurement is in step 4, but step 1 changes behavior.** The new question rule changes
   what each agent does on each stop. It ships with no live-host test and no eval. Build 5
   scripted scenarios on live Claude Code and one other host before the stop hook changes:
   a question with other work, a question with no other work, a plan that waits for approval,
   a dev server with `todo` work, two sessions.

Cut or defer: the soft claim in `next`; the browser line; Q11; hygiene part D (session
grading by an LLM judge) until the evals exist, because both answer "do agents follow the
agreement" and the evals answer it with less noise. Keep hygiene part A (`./factory audit`):
it is cheap, it has no model, and its "ticket held by a dead session" list is the missing half
of the claim guard. Rename it; "audit" already means these reports.

### 2d. What the audits missed

1. **Worktrees.** [V] See 2b. Claims, heartbeats, the pause and the goal markers are per
   checkout. The `parallel-agents` skill sends agents into worktrees.
2. **Prompt injection through board text.** [V] engine.mjs 381 puts the ticket title into the
   block reason word for word, with the authority of a hook. `context-recovery` injects ticket
   and memory text after a compaction. Titles can come from untrusted text: the `adopt` skill
   imports a project's old plans and issues, and cloud mode took requests from outside. The
   audit found that memory text can forge an entry (`cli.md` M3) but treated it as a format
   bug. Fix: hook text carries the id and a quoted, cut title, and says the title is data.
3. **Hook tampering and self-change.** Hooks are tracked files that run with the user's
   rights. An agent can edit `engine.mjs`, or write `.factory/state/hook-pause` itself. `update`
   keeps an edited hook as "yours". Nothing lists hooks that differ from the shipped ones.
   A cloned project runs its hooks after one trust prompt.
4. **`credentials.md`.** Plain text, readable by each agent, subagent and tool. "Never print a
   value" is prose. Values that an agent reads stay in the transcripts. [V] The usage-limit
   hand-off writes the agent's last 300 characters into the tracked ticket (claude.mjs 50-53,
   factory.mjs 5460-5475), and `board-commit` commits it. No audit names this path.
5. **Supply chain.** [V] The agreement tells agents to run `npx -y lavish-axi` with no
   version. That runs the newest npm release on each plan page.
6. **Linux and Windows.** Not tested by them (`cli.md` 450) or by me. From reading: the shim
   is `#!/bin/sh`, the git hooks are bash, `.codex/hooks.json` needs a POSIX shell, `.agents/
   skills` is a symlink, `caffeinate` and `nice` are Unix. Windows without Git Bash does not
   work. Say that in the README or test it.
7. **A corrupted board.** [V] An empty file in `todo/` came back from `next` as work:
   `"item": "empty.md"`, title empty. A file with merge-conflict marks raised no error. With
   worktree merges, conflict marks in tickets will occur. `next` must refuse or skip a file with
   no valid id.
8. **Scale.** [V] 500 done tickets: `next` 80 ms, `status` 86 ms. No problem. [V] The 1000th
   ticket of a type gets `F1000` and the CLI accepts it, but `board-commit.mjs` and the
   commit-msg hook match 3 digits. Low. The real scale risk is 10 sessions: HOOK-H3, one
   global pause, `board-commit` from each session.
9. **Token cost.** `design-review.md` covers it (about 9,000 tokens before a small fix). [J] I
   agree with the number's order. With prompt caching the money is small. The cost is
   attention: more rules, less obedience to each.
10. **Do agents follow the agreement?** The audits ran no agent. Evidence in the repo, both
    ways: [V] since 1 Sep, 313 of 356 non-board commits start with a ticket id (88%); 157 of
    158 done tickets have a `## Checks` and a `## Commits` heading; 1 commit in all history
    has a `Co-Authored-By` line. So rules with a CLI nudge or a git hook behind them hold.
    Against: [V] the 3 commits of this very audit carry no ticket id. And each incident in
    `memory.md` ("it asked for approval of a mock, built the whole backend behind it") is a
    record of a prose rule that failed. `docs/harness-measurement.md` says of itself: "It is
    not evidence". [J] Rules behind a mechanism are followed. Prose rules are unknown.
11. **The README is false in many lines** (section 1). No audit lists it as a defect.

### 2e. The design opinions (section 7 of the page)

- **Shorter agreement: agree.** Hard reason: Codex has a 32 KiB total, and 21.6 KB plus a
  user file is near it. Do not aim at a byte number. Keep in the agreement each rule that
  must hold when no skill is loaded: questions and defaults, test your work, external state,
  credentials. Move the rest. Measure with the evals.
- **Behavior evals: agree, and earlier.** This is the largest gap in the harness. But not as
  a gate on each text change: model runs are noisy and cost money. Run a small fixed set
  before each release and record the result with the version.
- **A light path for a small change: agree.** It is the largest daily cost. One command that
  opens and claims a ticket in one call. Define "small" by something a person can see (no new
  dependency, no schema, no security surface), or agents call large work small.
- **Board state at session start: agree, with 3 limits.** At most 10 lines. Never the whole
  memory index. Titles quoted as data (2d point 2). It also needs the owner to change D134.
- **Build a wait with its default: disagree with the mechanism.** See 2b.
- **Short CLI help: agree.** [V] `help ticket` is one paragraph of about 900 words.

---

## 3. Verdict

**The harness.** It is good, and its core ideas are right: files as the board, a derived
`next`, one stop engine, an explicit model of the user's presence, receipts for checks. It
comes from real failures and it is used: 158 done tickets and 88% of commits with a ticket id
in this repo. Its weak points are also clear. Claims between sessions are advisory. The stop
hook does not know the goal. The text is too long. The release needs many manual copies. And
nobody has measured whether agents obey the prose. It is a strong tool for one owner on one
Mac. It is not yet safe for many sessions or for a second user.

**The repair plan.** The findings are true: I confirmed all 8, and the reports are careful.
The plan built on them is sound in direction and not sound in three details that matter. It
leaves a session with no legal exit when a plan waits for approval. Its claim guard trusts a
heartbeat that lies and an identity that changes under a child agent. And it removes a guard
that a real incident created. It is also too big and in the wrong order: it changes behavior
before it can measure behavior, and it makes 26 changes through a release path it proved
unsafe.

### What I would change in the plan, most important first

1. Add a session-level wait (`./factory ask "<text>"` or equal) for a question with no ticket.
   Without it, Q2 pushes an agent past a plan approval. Fix HOOK-H3 and HOOK-M2 in the same
   change.
2. Before the stop hook changes, run 5 scenarios on live hosts. No audit ran a live host.
3. Finish the claim guard: no session id is a person and is allowed; a parent may move its
   child's ticket; a claim goes stale by ticket activity, not only by heartbeat; heartbeat on
   each tool call and each stop; the refusal points to `next`, not to the flag; state what
   holds across worktrees. Cut the soft claim in `next`.
4. Reorder: (0) cap to a warning and the downgrade guard, today; (1) the mirror test, the
   stronger lock and CI; (2) step 1a; (3) the record; (4) step 1b; (5) evals, then design.
5. Keep the two local guard rules, in each mode, with no handoff test. Rewrite D016 as a rule
   about what a refusal can protect. Decide if cloud mode lives; if not, remove its code.
6. Drop "a wait with a default is built after the handoff". A wait is hard. A default is a
   decision in memory and a line in the report.
7. Replace the 4 ownership fixes for `update` with one rule: back up each replaced or deleted
   file, and print the list. Render the skills region from the folders.
8. Heavy lock: use the report's fix, not the page's. Fix `withDirLock` (M5) in the same change.
   Tie the lock to the process group.
9. Add the missed work: board text as data in hook output, `next` skips a file with no valid
   id, the hand-off note leaves the tracked ticket or is cut to a fixed form, a version for
   `lavish-axi`, hooks that differ from shipped appear in `status`, a true README.
10. Correct the page: 0 to 1 critical, not 5; 21 nested todo tickets, not 7; "all 4 hosts"
    means adapters on recorded payloads; D021 already says what Q2 proposes.
11. Take Q8 to Q11 and hygiene part D out of this plan. Keep hygiene part A, renamed.

### What is right and must stay

- Each defect gets a test that fails first; each milestone ends with the suite and a blind check.
- "Nothing rolls to a project before the release guards exist", and "do not update
  my-marketing before UPD-C1".
- The refusal of a takeover of a live session's ticket, as a principle.
- The board, not the transcript, as the place the hook reads a wait from.
- HOOK-H1: `todo` work counts while a background task runs.
- The downgrade guard. One release command. Removing the nested board.
- The memory cap as a warning, and the retirement of stale decisions.
- No agent-desktop in the harness.
- The "do not change" list of the design review: files as the board, `next` with its exact
  command, the engine with thin adapters, one "Questions and defaults" section, blind
  verification, the exit-code-0 rule.
- Behavior evals before any cut of the agreement.

### What I could not check

- Any live host. All my hook runs used a hand-made payload for the Claude adapter only.
- Linux and Windows.
- The 6 release-guard experiments, the mutation results, the 5 practice upgrades, the
  transcript counts in section 8, and the two decision reports in detail.
- The full test suite (by rule).

Side effects of this review: one new file (this report). My read-only `./factory memory show`
calls at the repo root refreshed my session's heartbeat file under the ignored
`.factory/state/`. The temp folder and the test slot are removed.
