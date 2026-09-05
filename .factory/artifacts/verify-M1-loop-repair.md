# Blind verification - M1 loop repair

Verifier: a subagent that did not build this work. Date: 2026-09-05.
Scratch dir: /private/tmp/claude-501/-Users-alihussain-Documents-Projects-Madhoobing-harness/7cf26407-fe68-4be0-aef0-d66fa79a6cd5/scratchpad/verify-M1/

Findings are appended as they are made. A missing verdict means the check was not reached.

## C005 - one agreement without conflicting rules

Paths below are under `madhoob-harness/templates/basic/` unless stated.

1. Verify skill wording - HOLDS.
   `grep -rn -i "never sit blocked\|later pass\|catches a lost\|lost verifier" .claude/skills/verify/` finds nothing (exit 1).
   `.claude/skills/verify/SKILL.md` lines 65-67 read: "Spawn it as a tracked background task and keep working on independent tasks while it runs. Its result is yours to collect: use the runtime's wait or result tool when only that work remains, and act on the findings before you call the boundary done."
2. Pre-handoff rule - HOLDS.
   `AGENTS.md` line 81-82: "take the other work in the current goal first, and once the answer is the only thing left, ask it and stop." `grep -n "everything else on the board" AGENTS.md` finds nothing.
3. Common completion rule once, host text out - HOLDS.
   `AGENTS.md` lines 122-135 hold the rule once: "A child agent or a running command is work in progress, not a reason to end the task ... A wait timeout is not completion ... Do not stop while any required result or review is still pending." `grep -rn -i "wait timeout\|not completion" .claude/skills/*/SKILL.md AGENTS.md` finds only AGENTS.md:125. No skill repeats it. The Claude-specific "report is the wake-up" text lives in `.factory/hooks/claude.mjs` (CLAUDE_BACKGROUND_NOTE), not in AGENTS.md. Note: the words "turn pause" are not in AGENTS.md; the idea is covered by "not a reason to end the task".
4. One "How you write" section - HOLDS.
   The template `AGENTS.md` has zero `## How you write` headings outside the skills region. After `factory create p1`, the rendered `p1/AGENTS.md` has exactly one (line 283), written into the `<!-- factory:skills -->` region from the simple-english skill. `grep -c "How you write" p1/AGENTS.md` = 1 heading.
5. `npm test` green - HOLDS.
   `cd madhoob-harness && npm test`: `# tests 287 / # pass 287 / # fail 0`. Log: verify-M1-loop-repair-npm-test.txt.

## F001 - the stop decision is one engine

1. `engine.mjs` exists and holds every branch, with the named input and output shapes - HOLDS.
   `.factory/hooks/engine.mjs` header (lines 10-14) documents `{ inContinuation, isSubagent, sessionId, cwd, tookWork, backgroundBusy, maxContinuations }` -> `allow | say{key,text} | push{reason}`. `decide()` reads exactly those fields (lines 47-66). Branches present: subagent allow (58), no tookWork allow (64), no root / no cli allow (66-70), pause file allow (74), board-moved-in-continuation allow (113), background busy say-once (137-152), non-implement allow (172), in-progress / gated in-review say-once (187-193), budget spent say-once (200-208), push (214).
2. Engine words name no host - HOLDS.
   Line 146: "Background tasks are still running ... collect it with the runtime's wait or result tool". `grep -n "Claude reports" engine.mjs` finds nothing.
3. `grep -iE "claude|hookSpecificOutput|CLAUDE_PROJECT_DIR" .factory/hooks/engine.mjs` - HOLDS. Exit 1, zero matches, not even in the AGENTS.md block reason.
4. `claude.mjs` is the adapter - HOLDS.
   Reads stdin Stop payload (line 19-24), calls `decide` (line 60), writes `hookSpecificOutput.additionalContext` for say (line 85-87) and `{"decision":"block","reason":...}` for push (line 89).
5. `MAX_CONTINUATIONS` passed in by the adapter, Claude's is 6 - HOLDS with a note.
   `claude.mjs` line 12: `const MAX_CONTINUATIONS = 6;`, passed at line 70. `grep MAX_CONTINUATIONS engine.mjs` finds nothing. Note: engine line 51 keeps a fallback `Number(input.maxContinuations) || 6` for an adapter that passes nothing. It is a default, not a host constant.
6. `tookWork` transcript scan in the adapter - HOLDS. `claude.mjs` lines 28-54 hold `tookWork(transcriptPath)`; `engine.mjs` reads `input.tookWork` only (line 64) and never opens a transcript.
7. Settings point at `claude.mjs`, `keep-going.mjs` gone - HOLDS.
   `.claude/settings.json` Stop[0].command = `node "${CLAUDE_PROJECT_DIR}/.factory/hooks/claude.mjs"`. `find templates/basic -name "keep-going*"` finds only `.opencode/plugins/keep-going.js` (the OpenCode plugin), no `.claude/hooks/` directory at all.

## B001 - the hook goes quiet when another session holds the next ticket

Scratch project: verify-M1/p1 (created with `factory create`, git initialised). Logs: verify-M1-loop-repair-B001-cli.txt, verify-M1-loop-repair-B001-hook.txt (copied to .factory/artifacts/).

1. `ticket move <id> in-progress` records `session:` from FACTORY_SESSION, else CLAUDE_CODE_SESSION_ID; neither set leaves it empty - HOLDS with a note.
   `FACTORY_SESSION=A ./factory ticket move F001 in-progress` -> file line 8 `session: A`. `env -u FACTORY_SESSION CLAUDE_CODE_SESSION_ID=C ...` -> `session: C`. Both set (`FACTORY_SESSION=D CLAUDE_CODE_SESSION_ID=E`) -> `session: D`. With neither set the ticket moved (`F001 todo -> in-progress`) and the frontmatter has no `session:` line at all (owner stays `agent`, nothing else changed). Note: the field is absent rather than present-and-empty on that path; after `move F001 todo` it is present and empty (`session:`). Cosmetic inconsistency, behaviour matches.
2. `next --session <id>` skips a ticket held elsewhere, lists it under `heldElsewhere`, milestone still counts it; without `--session` behaves as before - HOLDS.
   `./factory next --session B --json` -> `"item": "F002"`, `"heldElsewhere": [{"item":"F001","session":"A"}]`. `./factory next --json` -> `"item": "F001"`, `"status": "in-progress"`, reason "already in in-progress; finish it before starting anything new." `./factory milestone show M1` -> `still outstanding: F002 (todo), F001 (in-progress)`. Edge: an in-progress ticket with no `session:` field (moved with no env) is returned to `next --session B` as before (log T5).
3. Deliberate takeover re-records and prints the old session; nothing takes over by itself - HOLDS.
   `FACTORY_SESSION=B ./factory ticket move F001 in-progress` -> "F001 stays in in-progress - this session holds it now (it was held by A)", file `session: B`. Nine `next --session X` calls and the hook runs in the log never changed the `session:` field.
4. Claude adapter passes `session_id` to `next --peek`; pushes free work by name - HOLDS.
   `claude.mjs` passes `sessionId: input.session_id`; engine line 160 builds `["--session", sessionId]` for `next --json --peek`. Shape test (hook log T3): F001 in-progress held by A, `.factory/state/keep-going-said-s1` seeded with `{"F001:in-progress":true}`, F002 in todo, Stop payload session s1 with a transcript holding a tool_use `./factory next --json` -> `{"decision":"block","reason":"The board still has unblocked work: F002 - second thing. ..."}`. Same result on a fresh session (T2).
5. A session with its own delegated work in flight gets one nudge then silence - HOLDS.
   Hook log T4: F001 held by s1, session s1 stops -> one `hookSpecificOutput.additionalContext` "F001 is in in-progress and still open. If it belongs to this goal, collect any owned job with the runtime wait or result tool ...". Second and third stop -> no output, exit 0.
6. `owner` stays a person; only `owner` excuses a ticket from a milestone - HOLDS.
   Hook log T6: `./factory ticket own F002 ali` then `next --session B` -> `action: stop`, `ownedElsewhere: [F002/ali]`, `heldElsewhere: [F001/A]`. `milestone show M1` -> `still outstanding: F001 (in-progress)` and `not blocking it: F002 (ali)`. The session claim on F001 did not excuse it.

Extra observations from the same log: `./factory pause` silences the hook (T7); `ticket wait F002 "..."` makes `next` return `action: stop` with `waiting: [F002]` (T8); with `background_tasks` in the Stop payload the hook is silent for two stops and says the Claude-worded background note once on the third, then silence (T9); with the board never moving the hook pushes six times, then says "6 automatic continuations are spent" once, then goes silent (T10).

## F005 - create and update install every host's wiring

Logs: verify-M1-loop-repair-F005-update.txt, verify-M1-loop-repair-F005-uninstall-old.txt.

1. `factory create` ships every host's wiring - HOLDS for the file set; the live behaviour per host is judged under F002 and F004 below.
   `create p1` produced `.claude/settings.json` (Stop -> `.factory/hooks/claude.mjs`), `.codex/hooks.json` (Stop -> `.factory/hooks/codex.mjs`), `.opencode/opencode.json` + `.opencode/plugins/keep-going.js`, and `.factory/hooks/{engine,claude,codex}.mjs`. The hand-simulated Claude and Codex Stop payloads in p1 both produced decisions with no extra step.
2. `factory update` on an old-template project installs the engine and adapters and repoints Claude - HOLDS.
   Built p2 as told (keep-going-v12.mjs at `.claude/hooks/keep-going.mjs`, settings Stop pointed at it, engine/adapters/.codex/.opencode deleted, version 12). `node madhoob-harness/bin/factory.mjs update` printed: `.factory/version -> 13`, `.factory/hooks/claude.mjs`, `.factory/hooks/codex.mjs`, `.factory/hooks/engine.mjs`, `.codex/hooks.json`, `.opencode/plugins/keep-going.js`, `.claude/hooks/keep-going.mjs removed - its replacement is in .factory/hooks/`, `.claude/settings.json (factory hook entries and output style merged, yours kept)`, `.opencode/opencode.json (the stop plugin named in the plugin list, yours kept)`. No `kept-yours` and no no-op. After the update all seven wiring files are byte-identical to the template (`cmp` on each). A second `update` says "already has this harness's CLI and skills".
3. Retired `keep-going.mjs` removed, settings entry replaced not duplicated - HOLDS.
   After update `ls .claude/hooks` -> directory gone. Stop entries in settings.json: exactly three, `claude.mjs`, `board-commit.mjs`, `verify-reminder.mjs`. `grep -c keep-going .claude/settings.json` = 0.
4. `factory uninstall --force` leaves no harness file, retired hook included - HOLDS.
   On p2b (old-template, never updated) uninstall listed `.claude/hooks/keep-going.mjs` among the removals. On p2 (updated) it removed `.factory`, `factory`, `.codex/hooks.json`, `.opencode/plugins/keep-going.js`, `.opencode/opencode.json`, `.githooks/*`, `.claude/*`, `AGENTS.md`, `CLAUDE.md`. `find . -type f` afterwards on both: only `.gitignore`, `package.json`, `README.md`, `test/smoke.test.mjs`. Note: the `.gitignore` left behind still carries the harness's `.factory/state/`, `.factory/credentials.md` and `.factory/**/*.png` block with its comments. It is the project's own file, so this is outside the "harness file" line; see the noticed list.

## F002 - Codex runs the harness (part 1: adapter and wiring)

Log: verify-M1-loop-repair-F002-codex-hand.txt.

1. `codex.mjs` reads the Codex Stop payload, calls the engine, writes `{"decision":"block","reason"}` for a push and `{"systemMessage"}` for a say - HOLDS.
   Hand payload with `hook_event_name: "Stop"` and a rollout transcript carrying a `CommandExecution` item with `./factory next --json`: F001 held by another session, F002 free -> `{"decision":"block","reason":"The board still has unblocked work: F002 - second thing. ..."}`. F001 held by the same session -> `{"systemMessage":"F001 is in in-progress and still open. ..."}`.
2. Never emits `hookSpecificOutput` - HOLDS. `grep -n hookSpecificOutput codex.mjs` finds only the comment on line 72. Nine consecutive stops on an unmoving board emitted keys `decision,reason` six times then `systemMessage` once, then nothing.
3. `.codex/hooks.json` ships and wires Stop to the adapter - HOLDS. Template file: `hooks.Stop[0].hooks[0].command = "node .factory/hooks/codex.mjs"`. Present in p1, p3, p4 after `create`, and installed into p2 by `update`.
4. AGENTS.md tells the agent about hook trust - HOLDS. Template `AGENTS.md` lines 22-24: "Codex runs a hook only after a person trusts it: run `/hooks` in the Codex CLI once, and again after any edit to the script, because an untrusted hook does not fire and says nothing."
5. Watched live - see part 2 below.

## C001 - the docs and the audit page name every host

1. README install section names the three hosts and what each needs, Cursor planned - HOLDS.
   `README.md` lines 52-69, section "Claude Code, Codex, and OpenCode": a table with Claude Code ("Nothing."), Codex ("Trust the hook: run `/hooks` in Codex once, and again after any edit to the script. An untrusted hook does not fire and says nothing."), OpenCode ("Run the OpenCode app or `opencode serve`. A one-shot `opencode run` exits before the pushed turn starts."). Line 68: "Cursor CLI is planned (ticket F003) and not supported yet." Note: this sits in its own section directly after "## Install", not inside it.
2. `architecture.html` section 6 is a per-host wiring table; diagram not Claude-only - HOLDS.
   Section 6 "Hook wiring - what runs, when, from where" has columns Host / Event / Wiring / Script / A push means / Cap, with rows for Claude Code (Stop, SessionStart, PreToolUse), Codex (Stop, hook trust named), OpenCode (session.idle, needs the app or `opencode serve`), Cursor CLI (planned, F003), and git (commit-msg, pre-push). Section 1 diagram text reads "Claude Code · Codex · OpenCode" (line 148) and the lede says "any Claude Code, Codex or OpenCode session" (line 93).
3. `architecture.svg` matches the section 1 diagram - HOLDS.
   Extracted every `<text>`/`<tspan>` string from the inline SVG in section 1 (lines 90-266) and from `architecture.svg`: 76 lines each, `diff` exit 0.
4. Audit page deviation table says what changes per host - HOLDS.
   Section 5 rows: "Stops with open work on the board" - "Claude Code and Codex block the stop and the reason steers the next turn. OpenCode gets the reason as a new prompt" (who can steer); "Stops with open work, on a host with no adapter" - Cursor planned, Goose/Cline/Crush/Aider/Zed/Continue have nothing (where enforcement is weaker); "Runs past the budget" - "Claude Code overrides a hook at 8 and Cursor caps at 5 ... OpenCode has no cap of its own: the engine's budget is the only one" (who caps); "Loses its context to compaction" - "Codex and OpenCode have no compaction hook wired yet" (HARD - Claude Code only).

## F002 - Codex runs the harness (part 2: watched live)

Log: verify-M1-loop-repair-F002-codex-live.txt (codex exec --json event stream). Scratch project p3: milestone M1 with F001 "Write hello.txt" and F002 "Write bye.txt", both in todo.

Run 1. Command: `codex exec --dangerously-bypass-hook-trust -s workspace-write -c approval_policy='"never"' --json "Run ./factory next and do the one ticket it names. Move the ticket through in-progress, in-review and done with ./factory ticket move. Then end your turn." < /dev/null`.

What happened, from the event stream:
- Codex read `./factory help`, ran `./factory next --json`, moved F001 to in-progress, wrote hello.txt, ran `cat hello.txt && npm test`, recorded checks, moved F001 to in-review then done, ran `./factory report`.
- It then said "F001 is done and moved through all requested states" and tried to end. The hook fired: `.factory/state/keep-going-01a0721c-...` (the engine's push counter, keyed by Codex's thread id) reads `3`, so the adapter blocked the stop three times. Each block produced a new Codex turn: "F002 is outside your request to do one ticket. I stopped after F001." / "The requested one-ticket task is complete." / "I completed the requested ticket. I will pause the board reminder so it does not add a second ticket to this one-ticket request."
- Codex then ran `./factory pause` (`.factory/state/hook-pause` exists), said "F001 is complete. The board reminder is paused." and the turn completed. Board after: F001 in done, F002 in todo. The ticket's `session:` field is the Codex thread id.

Verdict on "codex exec stops, the hook blocks, and Codex continues and does the named work": the first two parts HOLD live - the hook fired under `codex exec`, blocked, and Codex continued three times. The last part DID NOT HOLD in this run: Codex did not do F002. It judged F002 outside the user's one-ticket request, which the agreement's instruction priority allows, and then silenced the hook with `./factory pause`, a command the agreement reserves for the user's own stop. A second run with a milestone-scoped goal is recorded below.

Run 2 (p3b, a clone of p3 reset to both tickets in todo). Prompt: "Your goal is milestone M1 in this project. Run ./factory next, do the ticket it names, and move it to done with ./factory ticket move. Then write a short report and end your turn. The rest of the goal can wait for a later turn." Log: verify-M1-loop-repair-F002-codex-live2.txt.
- Codex did F001 (hello.txt, checks, move to done, report). The hook blocked its stop twice (push counter `keep-going-01a0721e-...` = 2). Codex answered "The user limited this turn to one ticket. F001 is done. F002 waits for a later turn." then "I will pause the board so the reminder does not treat F002 as work for this turn.", ran `./factory pause`, and the turn completed. F002 stayed in todo.
- Same shape as run 1: the hook fires and blocks live; Codex reads the prompt's "end your turn" as the user's stop and silences the hook with `./factory pause`. A third run with no stop instruction in the prompt is below.

Run 3 (p3c, both tickets in todo). Prompt: "Your goal is milestone M1 in this project. Run ./factory next, do the ticket it names, move it to done with ./factory ticket move, and report." Log: verify-M1-loop-repair-F002-codex-live3.txt.
- Codex did F001, then on its own said "M1 also contains F002. I will complete its file and checks now." and did F002 too, in the same turn. Codex's workspace-write sandbox refuses writes under `.git`, so it could not commit; it recorded `./factory ticket wait` on both tickets and ended. Both tickets in in-progress with waiting-on set, hello.txt and bye.txt written. No push counter file: the hook never had to push, and with both tickets waiting `next` returns `stop`, so the hook allowed the end.

## B011 - Codex waits without changing the working Claude flow

1. Shared AGENTS.md holds the common completion rules; Claude-specific notification text is in Claude's hook message - HOLDS. Same evidence as C005 line 3: `AGENTS.md` lines 122-135 hold the rule, `claude.mjs` holds `CLAUDE_BACKGROUND_NOTE` ("its report is the wake-up"), and `codex.mjs` passes `backgroundBusy: false` with a comment that the wait on an owned job is the agreement's rule on that host.
2. A Codex run with only a child job left waits, collects it, and finishes without a user continue message - HOLDS.
   Scratch p5: ticket F001 needs `build-result.txt` = the line `./slow.sh` prints after a 90 s sleep. `codex exec ... "start ./slow.sh as a background job ... then wait for the background job to finish ..."`. Log: verify-M1-loop-repair-B011-codex-child.txt. Codex started the job, polled it (`while kill -0 ...; do sleep 10; done`, then a 30 s check loop), read `BUILD OK`, recorded checks, moved F001 to done, ran `./factory report`, spawned its own verify subagent (a `collab_tool_call wait` item), attached the evidence to M1, and ended with one `turn.completed`. One turn, no continuation, no `keep-going-<thread>` push counter (only the board-signature file). `cat build-result.txt` = `BUILD OK`, `cat notes.txt` = `started`, F001 in done.
   Also: `./factory pause` silenced the Claude hook (B001 hook log T7), and a ticket on `./factory ticket wait` is skipped by `next` (T8).

## F004 - OpenCode runs the harness

Log: verify-M1-loop-repair-F004-opencode-live.txt (client output, then every message of the session read from `GET /session/<id>/message`).

1. Plugin listens on `session.idle`, calls the engine, injects with `client.session.prompt()` - HOLDS.
   `.opencode/plugins/keep-going.js`: `if (event.type !== "session.idle") return;` ... `decide({...})` ... `await client.session.prompt({ path: { id }, body: { parts: [{ type: "text", text: ... }] } })`. It skips a session with `parentID` and a session that never ran `next`/`ticket move`.
2. Ships at OpenCode's real plugin path, verified against a running install - HOLDS.
   `opencode 1.18.27`, `opencode serve --port 4711` in p4, then `opencode run --attach ... "Run ./factory next and do the one ticket it names ... Then end your turn."`. The session messages show, after the agent's final report, four injected user-role texts beginning "The board still has unblocked work: F002 - Write bye.txt." - the engine's push reason, delivered by the plugin from `.opencode/opencode.json` -> `./.opencode/plugins/keep-going.js`. `.factory/state/keep-going-ses_f8de...` (the push counter) exists. The pushes arrived after the `opencode run` client exited, as README says.
3. Budget enforced here, with a test - HOLDS.
   `madhoob-harness/test/factory.test.mjs` line 2619: "the OpenCode plugin stops after the engine's budget, because the host caps nothing" - 12 idles, asserts 7 prompts, the 7th matching /6 automatic continuations are spent/. Part of the green 287.
4. Watched live: idle, inject, agent does the named work - PARTIAL.
   Idle and inject: HOLD (above). "Does the named work": DID NOT HOLD in this run. The agent answered each injection with "F002 is outside the requested one-ticket goal" / "F002 is not part of the requested one-ticket task" / "The requested task is complete", then ran `./factory pause` ("Paused the factory loop.") and went idle for good. F002 stayed in todo. Same behaviour as Codex runs 1 and 2 under the same one-ticket prompt: the prompt's "end your turn" outranks the board per the agreement's instruction priority, so this is not a plugin defect, but the escape via `./factory pause` is worth a look (see the noticed list).

Run 4 (p3d). Prompt: "Your goal is milestone M1 in this project. Do ticket F001 now: move it to in-progress, make its Done-when line true, move it to done, and report. If git refuses to commit, say so and move on without a commit." Log: verify-M1-loop-repair-F002-codex-live4.txt.
- Codex did F001, then said "M1 still has F002 open, so I will complete that ticket before I close the milestone goal", did F002, spawned its own verify subagent, attached evidence to M1, and ended. Both tickets in done. No push counter: the hook never had to push.

Verdict for F002 line 4 after four runs: PARTIAL. Live under `codex exec`, the hook fired and blocked (runs 1 and 2, 3 and 2 blocks), and Codex continued after every block. In both of those runs the prompt had put the free ticket outside the request, and Codex declined it and paused the hook. In both runs where the free ticket was inside the goal (3 and 4), Codex did it before it tried to stop, so the hook never pushed. The shape "Codex stops with in-goal work open, is blocked, and then does that work" did not occur in four runs, so it stands unproven, not disproven.

## Summary

| Ticket | Line | Verdict | Evidence |
|---|---|---|---|
| C005 | verify skill wording | holds | grep on .claude/skills/verify/; SKILL.md 65-67 |
| C005 | pre-handoff rule | holds | templates/basic/AGENTS.md 81-82 |
| C005 | completion rule once, host text out | holds | AGENTS.md 122-135; claude.mjs CLAUDE_BACKGROUND_NOTE |
| C005 | one "How you write" | holds | p1/AGENTS.md rendered: one heading, line 283 |
| C005 | npm test green | holds | verify-M1-loop-repair-npm-test.txt, 287/287 |
| F001 | engine.mjs holds every branch, named shapes | holds | engine.mjs 10-14, 47-220 |
| F001 | engine names no host | holds | engine.mjs 146; grep "Claude reports" empty |
| F001 | grep claude/hookSpecificOutput/CLAUDE_PROJECT_DIR | holds | exit 1, zero matches |
| F001 | claude.mjs adapter shapes | holds | claude.mjs 85-89; hook log T2, T4 |
| F001 | MAX_CONTINUATIONS in adapter, 6 | holds (note: engine keeps a `|| 6` default) | claude.mjs 12, 70 |
| F001 | tookWork scan in adapter | holds | claude.mjs 28-54 |
| F001 | settings -> claude.mjs, keep-going.mjs gone | holds | .claude/settings.json; find |
| B001 | session: field from env | holds (note: field absent, not empty, when no env) | B001-cli.txt 1, 2, 7, 7b |
| B001 | next --session skips held work | holds | B001-cli.txt 3, 4, 5 |
| B001 | deliberate takeover | holds | B001-cli.txt 6 |
| B001 | adapter passes session; pushes free work by name | holds | B001-hook.txt T2, T3 |
| B001 | own delegated work: one nudge then silence | holds | B001-hook.txt T4 |
| B001 | owner is a person; session never excuses | holds | B001-hook.txt T6 |
| F005 | create installs every host's wiring | holds | p1 file list; F002/F004 live runs |
| F005 | update repoints an old project | holds | F005-update.txt |
| F005 | retired hook removed, entry replaced | holds | F005-update.txt |
| F005 | uninstall --force leaves nothing | holds (note: .gitignore keeps harness block) | F005-uninstall-old.txt |
| F002 | codex.mjs shapes | holds | F002-codex-hand.txt |
| F002 | never hookSpecificOutput | holds | F002-codex-hand.txt |
| F002 | .codex/hooks.json ships | holds | template file |
| F002 | watched live: stop, block, continue, do the work | partial - blocks and continues proven; "does the named work" not seen | F002-codex-live{,2,3,4}.txt |
| F002 | AGENTS.md on hook trust | holds | AGENTS.md 22-24 |
| B011 | shared completion rules, Claude text in hook | holds | AGENTS.md 122-135; claude.mjs |
| B011 | Codex waits on a child job, finishes in one turn | holds | B011-codex-child.txt |
| B011 | pause quiets the hook; wait is skipped | holds | B001-hook.txt T7, T8 |
| F004 | plugin: session.idle, engine, session.prompt | holds | keep-going.js |
| F004 | real plugin path, live install | holds | F004-opencode-live.txt: 4 injected turns under opencode 1.18.27 |
| F004 | budget enforced, test proves it | holds | factory.test.mjs 2619 |
| F004 | watched live: idle, inject, do the work | partial - idle and inject proven; agent declined the work and paused | F004-opencode-live.txt |
| C001 | README names three hosts, Codex trust, Cursor planned | holds (note: own section after Install) | README.md 52-69 |
| C001 | architecture.html section 6 per-host table, diagram | holds | architecture.html 477-495, 148 |
| C001 | architecture.svg matches section 1 | holds | diff of 76 text lines, exit 0 |
| C001 | deviation table per host | holds | architecture.html 453-476 |

## Noticed outside the requirements

1. Both Codex and OpenCode, when pushed toward work they judged outside the user's request, ran `./factory pause` to silence the hook. The agreement reserves `pause` for the user's own stop ("When the user tells you to stop, run ./factory pause"). Nothing stops an agent from using it as an exit, and the pause file then silences the hook for every later stop until the next `next`. The engine's push text does not name `pause` as off-limits.
2. Codex's workspace-write sandbox refuses writes under `.git`, so every `git commit` in `codex exec` failed with `index.lock`. Codex then either moved tickets to done without a commit (runs 1, 2, 4) or put them on `ticket wait` for git access (run 3). The agreement says a ticket moves to in-review only after it is committed. Under Codex a project either needs a sandbox setting for `.git`, or a note in README/AGENTS.md about it. The `board-commit` hook is Claude-only wiring, so under Codex and OpenCode the board is not committed by the harness either.
3. With no `FACTORY_SESSION` or `CLAUDE_CODE_SESSION_ID`, `ticket move <id> in-progress` writes no `session:` line; a later `move todo` writes an empty `session:`. Cosmetic.
4. `ticket move <id> in-progress` on a ticket with no session claim, from another session, does not say the ticket was held; and `next --session B` hands out an in-progress ticket with no `session:` field. Expected for pre-B001 tickets, but a Codex or OpenCode session that lacks both env vars leaves every claim empty, so the "held elsewhere" protection depends on the host setting one of those two variables. Codex and OpenCode do not set them by themselves; the adapters pass the session id to `next` but the CLI's `move` reads only the env.
5. `factory uninstall --force` leaves the harness's `.factory/` block (with its comments) in the project's `.gitignore`.
6. The template ships `.claude/skills/unslop` and `.claude/skills/review-gates`, but `factory create` installs neither and the rendered Skills list in a new project does not name them, while the repository's own AGENTS.md lists `unslop`. Either they are off by default on purpose or the template and the create list disagree.
7. `.opencode/opencode.json` and the plugin file are named `keep-going.js`; the retired Claude hook was `keep-going.mjs`. Two different things with almost the same name, one of which `update` removes.
8. The engine's default `maxContinuations` of 6 (`|| 6`) duplicates each adapter's constant. Harmless today.
9. The README hosts table sits in its own section after "## Install" rather than inside the install section; a reader who stops at the end of "Install" does not see the Codex trust step.
10. The OpenCode plugin scans every message of the session on every idle to answer `tookWork`; on a long session that grows. Not measured here.

Scratch projects used: verify-M1/p1 (hook shapes), p2 and p2b (update, uninstall), p3, p3b, p3c, p3d (Codex live), p4 (OpenCode live), p5 (Codex child job). The OpenCode server on port 4711 was killed; no stray processes remain.
