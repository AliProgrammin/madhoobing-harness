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

