# CLI audit - 2026-11-10

Scope: `madhoob-harness/bin/factory.mjs` (version 30), driven as an agent drives it.
All line numbers are in that file.

## How the test ran

- Each test ran in a new project under one `mktemp -d` folder, made with `factory create` and `git init`.
  One more project was made with `factory init` in a folder with a space in its name and no git.
- The vendored `.factory/cli.mjs` was byte-identical to `bin/factory.mjs` (`cmp`).
- `FACTORY_SESSION` gave the fake sessions. `CLAUDE_CODE_SESSION_ID` was unset for each call.
- `FACTORY_SLOT_DIR` and `FACTORY_HEAVY_LOCK_FILE` pointed into the temp folder. The real
  `/tmp/factory-slots-<uid>` and `/tmp/factory-heavy-<uid>.lock` were not touched.
- Each call ran under `nice`, with at most 4 CLI processes at one time.
- Nothing in the repository was edited, and the test suite of the repository did not run.
- One proof (M5) uses a temp copy of the CLI with one added delay line. It is marked.

In the repros, `f` means `node .factory/cli.mjs` in the test project, and `S=x` means
`FACTORY_SESSION=x`.

Severity: critical = data loss or wrong work handed out. high = wrong behavior an agent will
hit. medium. low.

---

## Critical

### C1. `next` gives one todo ticket to two live sessions, and the second claim is a silent takeover

Repro:

```
f ticket new "One"
S=s1 f next          -> implement F001
S=s2 f next          -> implement F001          (same ticket, still in todo)
S=s1 f ticket move F001 in-progress   -> F001  todo -> in-progress
S=s2 f ticket move F001 in-progress   -> F001 stays in in-progress - this session holds it now (it was held by s1)   [exit 0]
grep session .factory/tickets/in-progress/F001-one.md   -> session: s2
```

Result: s1 and s2 build F001 at the same time. s1 gets no message. s1 learns it only when it
runs `next` again, and then only in `--json` (`heldElsewhere`). The same thing occurs for a
ticket that `session limited` freed, and for the ticket of a dead session.

Cause:
- `cmdNext` (5690-5768) records nothing on the ticket. The claim is the later `ticket move`.
- `cmdTicketMove` (3993-4002) treats each `in-progress -> in-progress` move from another
  session as a deliberate takeover. It does not check that the old session is dead
  (`sessionAlive`, 1112). The exit code is 0.

Proposed fix: in `cmdTicketMove`, when the ticket is in-progress or in-review, its `session:`
is another session, and that session is alive, refuse with exit 2 and name the holder. Add
`--takeover` for the deliberate case. This closes the race, because the board lock already
makes the two moves serial.

---

## High

### H1. Two heavy checks run at one time after a holder dies (the parked race)

Measured. Each round: a lock file with a dead pid (what a killed holder leaves), then N
`verify run --heavy` started at the same moment, `FACTORY_HEAVY=1`. The check writes a start
line and an end line with a time. A round is bad when two checks overlap.

| waiters | rounds | rounds with 2 heavy checks at once |
|---|---|---|
| 2 | 30 | 0 |
| 3 | 125 | 6 (4.8 %) |
| 4 | 50 | 21 (42 %) |
| 4, no dead lock (control) | 30 | 0 |

No run hung, and no lock file stayed behind.

Repro (one round):

```
echo '{"pid":<a dead pid>,"nonce":"dead"}' > $FACTORY_HEAVY_LOCK_FILE
for i in 1 2 3 4; do S=w$i f verify run --heavy --label hr$i "./chk.sh w$i 0.12" & done; wait
```

A dead lock is common: SIGKILL, SIGTERM and SIGINT to the holder all leave the file, because
the release is an `exit` handler (1390) and Node runs no `exit` handler on a signal.
Measured: `kill -INT <holder>` left the lock file.

Cause: `tryHeavyLock` (1400-1437). All waiters read the dead text. Waiter A renames the lock
away, deletes it and takes the lock with `wx`. Waiter B, which read the dead text before,
renames A's live lock to `lock.<pid>` (1428). Before B links it back (1431), waiter C finds no
lock file and takes the lock with `wx` (1403). B's `linkSync` then fails with EEXIST, the error
is dropped, and B deletes A's lock (1434). A and C both run.

Proposed fix: make the recovery itself exclusive. Take a second lock (`mkdir <lock>.recover`)
before the rename, read the lock again inside it, and remove the lock only when its text is
still the dead text. Never rename a lock whose text you did not just read under that guard.

### H2. A killed holder's check continues, and the next heavy check runs beside it

Repro:

```
S=k1 f verify run --heavy --label k1 "sleep 4; echo done-k1 >> kill.log" &
kill -9 <pid in the lock file>
S=k2 f verify run --heavy --label k2 "echo k2-ran >> kill.log"     -> ran at once, lockWaitMs 22
cat kill.log   -> k2-ran, then done-k1
```

Result: the lock is recovered (good), but the first check is still running. No receipt
`verify-k1.json` exists. An agent that stops a background heavy job (TaskStop, timeout) gets
this each time.

Cause: the lock names only the pid of the CLI (1363, 1422). The check is a child of
`spawnSync` (4702-4704) and lives on.

Proposed fix: start the check in its own process group, write the group id into the lock, and
treat the lock as dead only when the group has no live process. Add SIGINT and SIGTERM
handlers that kill the group and remove the lock.

### H3. `slot take --session <id>` gives the same slot to two agents

Repro (no session id in the environment, the OpenCode case):

```
f slot take --session flagA   -> slot 5 (main)
f slot take --session flagB   -> slot 5 (main)
f slot list                   -> 5  free  main  flagB
```

Cause: the slot is live only while its session has a heartbeat (5062). `beat()` (1094-1101)
writes the heartbeat only for `sessionIdentity()`, the environment id. `slotOwner` (5069)
accepts `--session`, but nothing writes a heartbeat for that id. The slot is "free" from the
first moment, and the next caller overwrites `5.json`.

Proposed fix: in `cmdSlotTake`, write the heartbeat of the session that takes the slot. Also
refresh it in each command that accepts `--session`.

### H4. A second session can move a live session's ticket, with no word

Repro:

```
S=s1 f ticket move F002 in-progress
S=s3 f ticket move F002 in-review     -> F002  in-progress -> in-review   [exit 0]
S=s3 f ticket move F002 done          -> F002  in-review -> done          [exit 0]
```

Also: s1 holds F006 in in-review, `S=s2 f ticket move F006 in-progress` sets `session: s2`
and prints no "it was held by s1".

Cause: `cmdTicketMove` (3989-4023) never compares `ticket.session` with the caller, except
for the same-status case.

Proposed fix: the same guard as C1.

### H5. `goal done` passes while the session holds an in-progress ticket with no milestone

Repro:

```
f ticket new "adhoc one"
S=g1 f ticket move F002 in-progress
S=g1 f goal done "finished"     -> accepted, exit 0
```

Result: the stop hook lets the session end with its own ticket in in-progress. A goal of "one
bug" is normally a ticket with no milestone.

Cause: `cmdGoalDone` builds its scope only from tickets that have a milestone (4624-4626), and
`open` then filters on that scope (4627-4631).

Proposed fix: add to `open` each in-progress and in-review ticket whose `session:` is this
session, with or without a milestone.

---

## Medium

### M1. `$` in a wait text or an owner corrupts the ticket frontmatter

Repro:

```
f ticket wait F003 'costs $$5 and $& and $'"'"' end - default: none'
sed -n 1,9p .factory/tickets/todo/F003-c.md
  waiting-on: costs $5 and waiting-on: and
  owner: agent end - default: none
  owner: agent

f ticket own F004 'A$&B'      -> file has: owner: Aowner: agentB
```

Cause: `setField` (3650) passes the value as the replacement string of `String.replace`.
`$$`, `$&`, `` $` `` and `$'` are replacement patterns.

Proposed fix: `m[1].replace(has, () => line)`.

### M2. A memory entry with a duplicate id is deleted

Duplicate ids come from a git merge of two branches that each ran `memory add`.

Repro:

```
(memory.md holds D003 from the CLI; add by hand a second "### D003 - 2026-01-01 - Hand duplicate")
f memory list            -> shows both D003 lines; show D003 prints only the first
f memory retire D003 "dup"
f memory add "trigger write" "t"
grep "Hand duplicate" .factory/memory.md .factory/memory-archive.md   -> no match
```

Result: the second decision is gone from both files. No warning.

Cause: `memoryRead` (5157-5162). After the retire, the archive holds D003. The id is then "in
both files", the archive copy wins (`won`), and each live entry with that id is dropped
(`here.filter((e) => !won.has(e.id))`).

Proposed fix: detect a duplicate id among the live entries and refuse each write with an
error that names both headings. Drop a live entry only when its text equals the archive copy.

### M3. Memory text is not guarded: a heading line forges an entry or cuts the file

Repro:

```
f memory add "Forge" "body
### D050 - 2026-01-01 - Forged entry
forged text"
  -> D005; memory list now shows D050 "Forged entry"; the next add gets D051

f memory add "Tail breaker" "see
# Try it yourself
below"
f memory add "After breaker" "t"
f memory show D051     -> text is only "see"
```

Result of the second case: the word "below" left the decision, and memory.md has two
`# Try it yourself` headings.

Cause: `cmdMemoryAdd` (5293) checks only the last line of the text. `ENTRY_RE` (5125) and the
tail cut (5133) match a line anywhere.

Proposed fix: refuse a text that has a line matching `^### D\d+ - `, `^# Try it yourself`,
`^## Index` or `^## Entries`. The title already has this guard (`oneLine`).

### M4. Two `verify run` calls in the same minute write the same receipt file

Repro:

```
f verify run "true"     -> wrote .factory/artifacts/verify-2026-11-10-06-29.json   (pass)
f verify run "exit 7"   -> wrote .factory/artifacts/verify-2026-11-10-06-29.json   (fail)
```

Result: the pass receipt is gone. Two sessions that verify in the same minute also overwrite
each other. The name is in UTC, while `report` and `goal done` use local time.

Cause: the default label has minute resolution (4673), and the write has no `wx` (4726).

Proposed fix: add seconds and the session id or pid to the default label, and write with `wx`.

### M5. Two waiters can both remove a stale board lock; duplicate ids follow

Not reproduced on the shipped file: 100 parallel `ticket new` (25 rounds of 4) against a
stale lock gave 0 duplicates. Proved on a temp copy with one added line, a 30-75 ms wait
between `statSync` and `rmdirSync`: the first round of 4 gave two files with `id: F002`, and
each later command stopped with `the board is ambiguous`.

A stale lock is common: 12 of 40 `kill -9` during `ticket move` left `state/board.lock`.

Cause: `withDirLock` (1290-1294). Waiter A and waiter B both read an old mtime. A removes the
lock and makes its own. B then removes A's new lock, because `rmdirSync` does not know whose
lock it is. Also, `release` (1304-1309) removes the folder without a check of ownership, so a
holder that ran longer than 10 s removes the lock of the process that took over.

Proposed fix: put a token file with the pid in the lock folder. Take over with
`rename(lock, lock.<pid>)` (only one waiter wins a rename), check the pid is dead, then remove.
Release only when the token is yours.

### M6. `ticket own <id> Agent` makes the milestone complete with the ticket still open

Repro:

```
f ticket own F002 Agent      -> "F002 is back with the agent"; file has "owner: Agent"
(move the other M1 tickets to done)
  -> "M1 is complete ... F002 (Agent's) does not block it."
f milestone list             -> M1  2/3 done  complete
f next                       -> implement F002
```

Cause: `mine` (1121) and `cmdTicketOwn` (3912) compare in lower case. `milestoneStanding`
(1518) and `ticket list` (4223) compare exactly with `agent`.

Proposed fix: make `ownerOf` (1058) return `agent` for each spelling of the word.

### M7. A kill in the middle of a move can leave a ticket in in-progress with no session

40 trials of `kill -9` during `ticket move <id> in-progress` on a waiting ticket: 0 lost
tickets, 0 duplicates, 0 empty files. 27 not moved, 12 fully moved, 1 half moved: the file was
in `in-progress/` with no `session:` line. Each session's `next` then gets that ticket.
12 trials left `board.lock`; the next writer waited 10.0 s and then passed.

Cause: `cmdTicketMove` renames first (4014) and writes the fields after (4019-4023), each as a
separate non-atomic `writeFileSync` (3651).

Proposed fix: write the new frontmatter to a temp file in the target folder, rename it into
place, then remove the source.

### M8. `ticket move` accepts each jump with no word about unfinished blockers

Repro:

```
f ticket new "B" --blocked-by F001 ; f ticket new "C" --blocked-by F002
f ticket move F002 in-progress     -> accepted, F001 is still in todo
f ticket move F003 done            -> "F003  todo -> done", only the "no checks recorded" line
```

Cause: `cmdTicketMove` (3989-4060) does not read `blockedBy`.

Proposed fix: a warning line (not a refusal) that names each blocker not in done/, and a
warning for `todo -> done`.

---

## Low

- L1. `target run`: a case that is absent from the new output is reported as "passed in an
  earlier run and fails now". Run 9 printed `{"score": 0.95}` (threshold 0.9) and was recorded
  as a regression of `a`, "not met". Cause: `passed(cases[k])` with `undefined` (4969-4971).
  Fix: name it "missing", or ignore an absent case.
- L2. `target`: `command: "./score.sh" "arg two"` loses its first and last quote and runs
  `./score.sh" "arg two`: `/bin/sh: ./score.sh arg: No such file or directory`. Cause: the
  quote strip at 4761. Fix: strip only when the inner text has no quote.
- L3. `status` prints `last seen -1 min ago` (2 of 6 calls) for the calling session. Cause:
  `Math.floor` of a small negative age (5860); mtime has a sub-millisecond part (1106). Fix:
  `Math.max(0, ...)`.
- L4. The 1000th decision breaks memory. With D999 present, `memory add` prints `D1000`, the
  entry is not in the index, `memory show D1000` says "no memory entry", and the next add also
  prints `D1000`. Cause: `D\d{3}` at 5125, 5149, 5195, 5321. Fix: `D\d{3,}`.
- L5. A dated heading that a person adds under `# Try it yourself`
  (`## 2026-11-10 - Staging notes`) moves into `## Entries`, between D001 and D002, at the next
  `memory add`. Cause: the "stray" rule (5138-5142).
- L6. `milestone requires` on a CRLF milestone file: `error: M1 has no frontmatter`. Not true;
  `milestone show` reads the same file. Cause: the `\n`-only pattern at 4336. Fix: `FRONT_RE`.
- L7. Errors from the flag parser ignore `--json`: `f ticket new x --bogus --json` prints text
  on stderr and nothing on stdout. Cause: `JSON_MODE` is set after `parseArgs` (6083-6084).
- L8. `ticket show --json` has `status: "<folder>"`, not `"ok"`: the ticket's own `status`
  overwrites the envelope (4238). Help documents this only for `next`.
- L9. `f ticket new --help` prints `error: no command 'new'` (6088).
- L10. A title that is only a bracket list (`"[a, b]"`) is read back as a list: `ticket list`
  shows `a,b`, and `--json` gives an array (1029).
- L11. `ticket evidence F002 /etc/hosts` is accepted and stored as `../../../../etc/hosts`
  (3823). No limit on title length: a 5000-character title is stored whole.
- L12. A closed pipe gives a raw Node stack trace (`Error: write EPIPE` at `out`, 181), for
  example `f next --peek | head -1`. The exit code was 0 in each trial, and a write command
  had already written.
- L13. `FACTORY_HEAVY_LOCK_FILE` in a folder that does not exist: `error: ENOENT ...`, exit 4,
  not the `heavy-lock` error. Cause: 1407 handles only EACCES, EPERM and EROFS.
- L14. `agent start a1 ...` a second time overwrites the brief of an agent in flight, with no
  word (4500-4512).
- L15. `next` shows the old `## Hand-off` note to each later session that is not the
  ticket's session (5724). The note says "the last session stopped at its usage limit" also
  when the last session did not.
- L16. `next` sorts by id text (5574-5576), so each B and C ticket comes before each F ticket.
  The comment says "ids (creation order) decide".
- L17. The duplicate-id hint names the second path (1239). With `F004-copy.md` and `F004-x.md`
  it tells the agent to renumber the original, and the `blocked-by: [F004]` of other tickets
  then points at the copy.
- L18. `session limited` in a folder with no git writes "Changed files (git status): none."
  (5463-5468). It did not look.
- L19. `next` with no session id gets a ticket that a live session holds (5566 needs
  `session`). The help says so. It is still the same double work as C1 for OpenCode.
- L20. Wording: "F003 no longer block it" (4350), "F003 still name it" (4073).

---

## Verified: works as the help says

Board and loop
- `create`, `init` (also in a path with a space, with no git, and with a unicode folder name),
  `update`, `update --dry-run`, `uninstall` with and without `--force`: correct results and
  exit codes; `init` kept the project's own AGENTS.md and `uninstall` gave it back unchanged.
- Exit codes: 0 ok, 2 bad request, 3 not a project, 1 for a failed check or a stopped target.
- `ticket new`: types, `--milestone` (case-insensitive), `--blocked-by`, `--owner`; unknown
  type, milestone and blocker are refused; unicode and long titles work; a line break is
  refused; a hint from a subfolder names the right relative shim.
- `ticket move`, `checks`, `checks --receipt` (pass receipt accepted, fail receipt refused),
  `evidence` (no double line, auto-link at in-review), `wait` and `--clear`, a move clears
  the wait, `own` and `--clear`, `next --as`, `block`, `--on`, `--clear`, self-block refused,
  `list` filters, `show`, `renumber`.
- Order: unfinished work first; a blocked ticket comes only after its blocker is in done/.
- A cancelled blocker: the cancel names the stuck tickets, and `next` says `stop` with the
  cause and the fix. A cycle is named. A `blocked/` ticket and a person's ticket are named.
- Duplicate id in one folder or two: each command refuses, with a hint.
- Milestones: `new`, `list`, `show`, `requires`, `--clear`, wrong-milestone and unknown ids
  refused, a person's and a cancelled ticket are excused and named.
- `goal done` is refused while a milestone of the goal has work; `goal continue`; a wait
  lets it pass; `pause` and resume by `next`; `--peek` changes nothing; `report` writes the
  top of progress.md.
- Cloud mode: wait, report and status lines reach `outbox.jsonl`; `--to` is checked.
- `--json`: valid JSON from each of 45 commands tested, on success and on error (see L7).

Sessions
- A ticket of a live session is skipped by other sessions (`heldElsewhere`).
- Heartbeat: at 29 minutes the ticket is held; at 31 minutes `next` gives it out with
  `freedFrom`; one command by the old session makes it live again.
- `session limited`: frees the tickets at once, writes the hand-off note with time, reset,
  note and changed files; `status` lists the session; after another session took the ticket,
  the limited session gets other work. Bad `--until` and bad session ids are refused.

Memory
- `add`, `supersede`, `retire`, `show` (live and archived ids, any case), `list`, `index`,
  `migrate` (old shape, every word kept; second run is a no-op).
- Cap: warning from 100 lines, refusal at 120, `supersede` still works at the cap, `retire`
  frees one line.
- A marker on the last line of a text is refused; a marker elsewhere is kept.
- 20 adds from 4 processes at once: 20 entries, no duplicate id.

Slots
- `take` (same slot again for the same session and name), `--as`, `free`, `list`, across two
  projects; a slot of a dead session goes to the next caller.
- 15 rounds of 4 parallel takes: no duplicate slot.

Heavy queue
- `heavy: 1`: the second run waits (lockWaitMs 1336) and never overlaps.
- `heavy: 2` with 4 runs: at most 2 at one time.
- Exit code 1 for a failed check, with the receipt written. `heavy: 0`, `two` and
  `FACTORY_HEAVY=1.5` stop with `bad-config`; a non-heavy run does not read the value.
- A lock of a dead holder is recovered in 22 ms; an empty lock file after 10 s; a nested heavy
  run does not wait for its parent.

Target
- The documented block; `run`, `show`, `reset`; case-insensitive id; no score line and a
  failing command record nothing and exit 1; regression (exit 1, stops, never the best run);
  plateau; run cap; a raised plateau or cap clears the stop; a changed threshold stops until
  `reset`; an invalid block is a question and `reset` is refused; `direction: down`;
  `next` returns `climb`, then `stop` with the question.

Board concurrency
- 40 `ticket new` from 4 processes at once: 40 ids, no duplicate, no error.
- 40 `kill -9` during a move: no lost, double or empty ticket file (see M7 for the one half
  move).

## Not tested

- The stop hook engine and the host adapters (`.factory/hooks/`), the git hooks, and the
  Codex, Cursor and OpenCode wiring.
- 5 processes at one time: the limit for this audit was 4, so each race used 4.
- Windows paths and locks; Linux (`caffeinate` branch only).
- The real 30-minute wait: the heartbeat file time was set back with `os.utime`.
- A crash between the two writes of `memoryWrite` (archive, then memory.md), and a kill in
  the middle of one `writeFileSync`.
- The marketing template, `--with`, `skills enable/disable` of each optional skill, and
  `update` from an older version.
- `status` estimate from real git history of done tickets.
