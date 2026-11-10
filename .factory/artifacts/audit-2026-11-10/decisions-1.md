# Audit 2026-11-10 - live decisions D001 to D075

Scope: each live decision D001-D075 in `.factory/memory.md`, checked against the shipped agreement,
CLI, skills, hooks and tests. Read-only. No full test suite ran. CLI experiments ran in a scratch
project made with `factory create` in a temp folder, which is deleted.

Short paths used below:

- `AG` = `madhoob-harness/templates/basic/AGENTS.md`
- `CLI` = `madhoob-harness/bin/factory.mjs` (identical to `.factory/cli.mjs`: `diff -q` printed nothing)
- `ENG` = `madhoob-harness/templates/basic/.factory/hooks/engine.mjs`
- `HOOKS` = `madhoob-harness/templates/basic/.factory/hooks/`
- `SK` = `madhoob-harness/templates/basic/.claude/skills/`
- `TEST` = `madhoob-harness/test/`
- `MEM` = `.factory/memory.md`

## Counts

| Verdict | Count | Ids |
|---|---|---|
| FOLLOWED | 46 | D001 D004 D006 D010 D011 D013 D014 D015 D018 D021 D022 D023 D024 D026 D027 D028 D029 D030 D031 D032 D033 D034 D035 D036 D037 D038 D039 D041 D042 D044 D045 D046 D047 D048 D050 D053 D054 D055 D061 D062 D064 D067 D069 D070 D073 D074 |
| VIOLATED | 6 | D008 D012 D016 D017 D019 D075 |
| STALE | 10 | D002 D003 D009 D049 D051 D052 D056 D065 D068 D071 |
| DUPLICATE | 3 | D020 (of D001), D040 (of D068), D043 (of D070) |
| UNCLEAR | 7 | D005 D057 D058 D059 D060 D063 D072 |

Total: 72 live decisions (D007, D025 and D066 are in the archive).

Note: D053, D061 and D062 are FOLLOWED on code evidence only, not proved live. Many FOLLOWED rows
carry a stale clause; the Evidence column names it.

## Finding outside the list: the index is full

`./factory memory list` prints 120 lines. The cap is 120. In the scratch project, with a copy of this
`memory.md`, `./factory memory add "Audit probe" "probe text"` gave:
`error: the index has 120 lines and the cap is 120. Remove a decision that is no longer true first` (exit 2).
So the next decision of the user cannot be recorded with `memory add`. AG:302-303 tells the agent to
record it at once. The STALE and DUPLICATE rows below free about 13 lines.

## Table

| Id | Title | Verdict | Evidence | Proposed action |
|---|---|---|---|---|
| D001 | The harness is standalone; the app is optional | FOLLOWED | Scratch `factory create` and every board command ran with node only, no app. AG:81-85 says the web UI is optional. | Keep. Retire D020 into it. |
| D002 | Review-tool overhead includes the extra process and port | STALE | It is a proposal. D065 chose "no Lavish replacement". D086 keeps Lavish. AG:226-227 names Lavish. | Retire: "the proposal was declined in D065". |
| D003 | Audit and agree before this broader repair | STALE | One-time step. The plan was approved in D065. B011 and C005 are in `.factory/tickets/done/`. | Retire. |
| D004 | Preserve the working host when fixing another host | FOLLOWED | `HOOKS/claude.mjs:106-110` keeps Claude's own background wake-up note. Codex has its own wait path: `HOOKS/codex.mjs:72` (`ownedWait`). Small drift: AG:143-144 and AG:54-58 carry host-specific mechanics, which D004 says the shared file must not hold. | Keep. |
| D005 | Check memory and the working baseline before a fix | UNCLEAR | The rule exists only in this memory entry. `.factory/project.md` holds no rule. No agreement line, skill or test carries it, so nothing proves that sessions follow it. | Move the rule into `.factory/project.md` or the `harness-version-change` skill, then retire the entry. |
| D006 | Do not claim prompt changes provide runtime enforcement | FOLLOWED | AG:34-35 "A markdown rule does not enforce a runtime action. Do not say that it does." Stale tail: "B011 ... is not implemented yet", but B011 is in `tickets/done/`. | Supersede with the same text without the B011 sentence. |
| D008 | A waiting turn names its wait, once | VIOLATED | Decision: the agent says one line, once, then nothing. Now the hook says the line and the agent must not: AG:73-74 "the stop hook shows the user one line ... Do not repeat that status in your reply." The line repeats on each such stop: ENG:64-66 "it may repeat on every such stop". Changed by commit 37a6d99 (F047, 2026-10-01). Tests: `TEST/stop-hook.test.mjs:481,510`. | Supersede D008 with the F047 rule: the hook shows the wait line to the user, the agent does not repeat it. |
| D009 | Verification is agile, not a protocol | STALE | "A quiet verifier is noted and the work continues" is replaced: `SK/verify/SKILL.md:67-71` says collect the result, message once, respawn once, then verify yourself. D066 recorded the replacement and is retired, so no live entry says so. Still true: findings file `verify-<id>.md` (`SK/verify/SKILL.md:49-51`). "One blind pass per ticket" conflicts with D048 (never per ticket). | Supersede with: verifier writes findings to `verify-<id>.md` as it goes; the parent collects the result before the boundary is done. |
| D010 | The stop hook is supportive, never an enforcer | FOLLOWED | A session that took no work never hears from it: ENG:136. Budget of 6 pushes: ENG:126, 364-372. Wording conflict with D042 ("enforcement half ... cannot decline a Stop hook") and with the `goal done` refusal (see D016). | Keep. Reword the D042 title or this one so both use one word for the hook. |
| D011 | Proof rounds converge by triage and a cap | FOLLOWED | CLI:4122-4125 prints the triage rule, "Parked findings" and "Proof rounds: N". `SK/verify/SKILL.md:101-103` (M000 file), 112-114 (two rounds). Drift: the skill says "a ticket or a milestone"; the decision says "per milestone". | Keep. |
| D012 | The CLI never hardcodes judgement about a project | VIOLATED | CLI:284 `const ADMIN_WORDS = /\b(access\|credential\|permission\|token\|environment\|deploy)/i` and CLI:3880 `flags.to \|\| (ADMIN_WORDS.test(value) ? "admin" : "requester")`. This is a keyword table that decides who answers a question (cloud mode, commit 2af47a0, 2026-09-03). `--to` overrides it. No `TODO.md`/`ROADMAP` table exists (grep found none). The order-prose check (D030) and `skills drift` (D028) also read text, by later decisions. | Decide: accept the table as an exception in D012, or drop the default and require `--to` in cloud mode. |
| D013 | The agent owns a ticket the whole way to done | FOLLOWED | Scratch: `./factory ticket move F004 done` from todo gave `F004  todo -> done`, exit 0, with a warning only. | Keep. |
| D014 | next orders by id, not by milestone | FOLLOWED | Scratch: F001 (no milestone), F003 (M1), F004 (no milestone) in todo; `next --peek` returned F001. Help text: "Unfinished work ... comes before new work, then id". | Keep. |
| D015 | Nothing is installed globally | FOLLOWED | `grep -nE 'homedir' CLI` finds nothing; `HOME` is `".factory"` (CLI:149). Scratch create wrote only inside the project. Stale clause: "the harness improving does not update projects" - `factory update` exists. Exceptions outside create/init: the heavy lock `/tmp/factory-heavy-<uid>.lock` (help verify) and `scripts/codex-lavish-global.mjs` (D088, personal wiring by the user's request). | Supersede to drop the stale cost clause and name the two exceptions. |
| D016 | The harness sets guidelines, it does not gate | VIOLATED | (a) "`verify` ... removed; the CLI owns work state only" - `factory verify run` now runs checks (help verify; AG:38-39). D105 says it "replaces the rule that the CLI never runs checks" but did not supersede D016. (b) `goal done` is refused: CLI:4640-4641 `"goal-open", "goal done is refused: ..."`, test `TEST/stop-hook.test.mjs:129`, commit 0612ae9 (2026-10-01). (c) `memory add` refuses at 120 lines. (d) `HOOKS/cloud-guard.mjs` denies commands in local mode after the handoff line (test `stop-hook.test.mjs:353`). | Supersede D016: state the gates that exist on purpose (verify run, goal done, memory cap, guard after handoff), and that ticket moves stay ungated. |
| D017 | The stop hook blocks on unstarted work only | VIOLATED | Decision: in-progress gets a non-blocking reminder. Now ENG:344-349 "in-progress is pushed too", ENG:378-391 returns `kind: "push"`. Test `TEST/stop-hook.test.mjs:97` "M1: own in-progress work with no background job is pushed". Commit 0612ae9 (B030, 2026-10-01). Background jobs still pass: ENG:230-278. | Supersede D017 with the B030 rule: own open work with no running job is pushed; a running job is a wait. |
| D018 | AGENTS.md is the agreement; CLAUDE.md is the doorway | FOLLOWED | Scratch create: `CLAUDE.md` is `@AGENTS.md`. Scratch init over an existing `AGENTS.md`: it kept the file, appended one pointer line, wrote `.factory/working-agreement.md`, and `CLAUDE.md` imports that. CLI:502-503, 1940. | Keep. |
| D019 | Some skills ship with the harness without being part of it | VIOLATED | Decision: `security-check` stays out of the AGENTS.md list. Now `SK/security-check/SKILL.md:4` has `menu:` and CLI:428-434 lists each skill with a menu. Scratch AGENTS.md lists `security-check`, `parallel-agents`, `adopt`, `browser`, 12 skills in all. Only `red-team-review` ships unlisted (no `menu:` line). The list is always-loaded context, which is the cost D019 names. | Decide: remove `menu:` from skills the loop does not call, or supersede D019 with "every agent-usable skill is listed; user-only skills are not". |
| D020 | The harness stands alone; the UI depends on it | DUPLICATE | Same rule as D001. Extra clause "nothing goes into the harness to serve the UI" is partly bent: `SK/browser/SKILL.md:16` writes `.factory/state/browser.url` for the app. | Supersede D001 and D020 with one entry. |
| D021 | A question ends the turn | FOLLOWED | AG:94-95 "Do the other work in the goal first. Then ask all remaining questions in one batch, and stop." Drift: "every other ticket" became "other work in the goal" (C005, recorded only in retired D066). | Keep, or reword to "other work in the goal". |
| D022 | A Stop hook says a thing once and then stays silent | FOLLOWED | ENG:218-228 `sayOnce`; spent-budget message once: ENG:364-372; climb push cites D022: ENG:302. The user-only wait line can repeat (ENG:64-66); it wakes no agent. | Keep. |
| D023 | The agent orchestrates; the harness does not schedule it | FOLLOWED | CLI:4122 "which is a natural place to verify" (a hint). AG:216-218 "The harness reminds you at a boundary. It does not force you." Tension: `goal done` refusal (D016). | Keep. |
| D024 | Design and discussion are separate surfaces | FOLLOWED | `SK/plan-review/SKILL.md:14` sends a UI design to `design-mock`. `SK/design-mock/SKILL.md:16,31`. | Keep. |
| D026 | Skills live in .claude/skills/ | FOLLOWED | Scratch create: `.claude/skills/` plus the link `.agents/skills`. AG skills region. | Keep. |
| D027 | One Lavish session served at a time | FOLLOWED | `SK/plan-review/SKILL.md:24-29,44`. Discipline only, by the skill's own words (line 41). | Keep. |
| D028 | Skill-drift reconciliation ships as a copyable prompt, not a runner | FOLLOWED | Scratch `./factory skills drift` printed "hand this to an agent:" and a goal-based prompt. No session is started. | Keep. |
| D029 | A ticket can wait on a person, and that is the only prose-free stop | FOLLOWED | Scratch: `ticket wait F002 ...` set `waiting-on:`; `next` skipped F002; `ticket move F002 in-progress` printed "wait cleared". Title drift: `goal done` (D073) and `pause` are also stops without prose. | Keep. |
| D030 | An order that matters lives in blocked-by, never in the body | FOLLOWED | Scratch: body line "Sequence this after F003." made `next` warn and name `./factory ticket block F001 F003`. | Keep. |
| D031 | Every word a person reads is Simplified Technical English | FOLLOWED | Scratch `.claude/settings.json` has `"outputStyle": "simple-english"`; `.claude/output-styles/simple-english.md` ships; CLI:2884-2885 keeps a project's own style. | Keep. |
| D032 | A skill that is not optional is not a choice, so update installs it | FOLLOWED | CLI:606-611. | Keep. |
| D033 | Automic Vault is uninstalled, and the secrets skill is retired | FOLLOWED | CLI:928-940 `RETIRED` holds `secrets`. No `secrets` skill in `SK/`. Side effect: `./factory skills drift` in this repo reports `.factory/memory.md`, because this entry names the tool. | Keep. Park the self-report as a small defect. |
| D034 | A skill that leaves the harness goes into RETIRED | FOLLOWED | CLI:928-940 (name, since, why, keywords, heading, instead); CLI:872. | Keep. |
| D035 | Drift is asked for, not only reported at the toggle | FOLLOWED | `./factory skills drift` ran on demand here and in the scratch project. `help update` covers the report at update. | Keep. |
| D036 | The board lock releases only if it still owns the lock | FOLLOWED | CLI:1299-1311 (guarded release). Test `TEST/factory.test.mjs:3854-3868` (24 writers). | Keep. |
| D037 | A vendored CLI edit is mirrored into the source in the same session | FOLLOWED | `diff -q .factory/cli.mjs madhoob-harness/bin/factory.mjs` printed nothing. | Keep. |
| D038 | All memory lives in the project's memory.md | FOLLOWED | The global `~/.claude/CLAUDE.md` carries the rule. AG:301-310 names `.factory/memory.md` only. The shipped template does not forbid the built-in memory folder for other users. | Keep. |
| D039 | The harness runs on itself | FOLLOWED | `./factory help` runs in this repo; `.factory/memory.md` is the only decision log. | Keep. |
| D040 | One decision engine, one thin adapter per host | DUPLICATE | Same as D068. "Nine branches" is out of date. | Supersede D040 and D068 with one entry. |
| D041 | All four hosts in the first pass | FOLLOWED | `HOOKS/claude.mjs`, `codex.mjs`, `cursor.mjs`, `.opencode/plugins/keep-going.js` ship. F003 is in `tickets/done/`. Conflicts with the text of D065 and D068 ("Cursor ... is not in this pass"). | Keep. |
| D042 | MCP cannot carry the enforcement half | FOLLOWED | No MCP server in the template (grep finds "mcp" only in `SK/red-team-review/reviewer-brief.md`). Wording conflict with D010. | Keep. |
| D043 | The .factory name collides with Factory AI's droid CLI, and we keep it | DUPLICATE | Same as D070. | Retire D043, keep D070. |
| D044 | Work proved in one project is not shipped | FOLLOWED | B003 is in `tickets/done/`. Template has `HOOKS/board-commit.mjs`, `context-recovery.mjs`, `.githooks/commit-msg`, `.factory/agents/`. Stray line inside the entry: "Not for: ticket status ..." (MEM:429) belongs to the file header. | Keep. Remove the stray line. |
| D045 | A skill is the harness's only when its SKILL.md carries harness: true | FOLLOWED | CLI:401, 588, 813. | Keep. |
| D046 | Grill the user up front, while they are present | FOLLOWED | AG:181-184; `SK/grill/SKILL.md:31,45,76`. | Keep. Merge with D047. |
| D047 | One approval, at the end of grilling | FOLLOWED | AG:183 "get one approval"; `SK/plan-review/SKILL.md:55`; progress file CLI:160, 4161. | Keep. Merge with D046. |
| D048 | Cut the ceremony, keep the harness | FOLLOWED | AG:124-125, 216-217. Drift: a high-risk ticket is now a boundary too (AG:216), by D140. Stale clause: "measure one milestone ... pulls the plug". | Supersede to drop the one-time measure. |
| D049 | The software factory, phase 1 | STALE | "Production deploys always wait for a human" conflicts with D051, D083, D094. "The first project wired is Orbit itself" conflicts with D056. D113 says the runner is likely destroyed. No spend cap in `factory-bridge/bridge.mjs` (grep for spend, budget, dollar: nothing). | Retire, or supersede with the clauses that still hold. |
| D050 | A ticket carries its proof | FOLLOWED | Scratch: move to in-review printed "evidence linked: .factory/artifacts/verify-F002.md" and wrote `## Evidence`. CLI:3771 `(local only)`. | Keep. |
| D051 | Production is allowed for the factory in some projects | STALE | Depends on the runner, which D113 says is likely destroyed. D083, D091 and D094 hold the newer production rules. `HOOKS/cloud-guard.mjs:166` still refuses a stage named prod. | Retire or merge into D083. |
| D052 | The software factory plan is approved | STALE | "Over Tailscale" conflicts with MEM:831 "No Tailscale" and with D057 (CloudFront). Runner: D113. Still true: cloud mode is a switch in `.factory/config` (AG:81). | Retire. |
| D053 | An attached file is part of the requirement | FOLLOWED | `factory-bridge/orbit.mjs:31-39` (list, download); `bridge.mjs:140,325-334`; F032 in `tickets/done/`. Not proved live. | Keep while the bridge lives. |
| D054 | The factory may push to main | FOLLOWED | `HOOKS/cloud-guard.mjs:158-167` has no push-to-main rule; `--force` stays. Test `TEST/factory.test.mjs:4538-4541`. | Keep. |
| D055 | The factory never shares a checkout with a person | FOLLOWED | AG:83-84 "Use separate checkouts, boards and agent sessions for the two modes." | Keep. |
| D056 | Orbit is the ticket system and nothing else | STALE | "No factory session touches Orbit; ORBIT is no longer a bridge target" is reversed by MEM:879 ("this reverses the 2026-09-04 rule ... for the runner clone"), by D083 (runner ships Orbit) and by D101 (cloud Harness lists only Orbit). Never superseded. | Supersede with: the user's own checkout `~/Documents/Projects/orbit` is never touched. |
| D057 | The Harness app gets a web mode served from the VM | UNCLEAR | App scope, not harness. `madhoobing-harness-ui/vite.web.config.ts` and `vite.server.config.ts` exist. The VM and CloudFront part is in doubt (D113). | Ask the user if the VM is gone; then supersede to "web mode exists". |
| D058 | One Orbit project, AIPick, is the factory's only inbox | UNCLEAR | Code agrees: `factory-bridge/bridge.mjs:42-44,179-181` (one `inbox` key). The live config is on the runner (D113). | Keep if the factory returns; else retire. |
| D059 | The Factory Orbit user gets the email factory@orbit.app | UNCLEAR | External account fact. Nothing in the repo proves it. It is a "Try it yourself" fact, not a decision. | Move to `# Try it yourself`, retire the entry. |
| D060 | Factory features belong in the bridge or cloud Harness | UNCLEAR | Rule about another repository (Orbit). Not provable here. | Keep while the factory lives. |
| D061 | Agents need the ability to attach selected evidence | FOLLOWED | `factory-bridge/bridge.mjs:27` (`EVIDENCE_PROMPT`, optional), `evidence.mjs:60-77`; F031 in `tickets/done/`. Not proved live. | Merge with D062. |
| D062 | Evidence must appear as native attachments in Orbit | FOLLOWED | `factory-bridge/evidence-browser.mjs:10-32` (browser upload through Orbit's UI). Not proved live. | Merge with D061. |
| D063 | factory@orbit.app has no mailbox; direct provisioning authorized | UNCLEAR | One-time authorization for an external account. Not provable here. | Retire: the action is complete. |
| D064 | The orchestrator waits for its own running agents and renders | FOLLOWED | AG:135-139, 146-148. The entry is a chain of corrections that points at D004. | Supersede with one clean sentence. |
| D065 | Harness repair: scope and guard rails | STALE | One-time scope. "No liveness detection" is replaced: CLI:1086-1088 `HEARTBEAT_STALE_MS = 30 * 60_000`, AG:54 (B031, commit 3014534). "Cursor ... not in this pass": F003 is done. "No factory update on any existing project": D110 and D138 roll out updates. | Retire. |
| D067 | Every host's wiring is installed always | FOLLOWED | Scratch create wrote `.claude/`, `.codex/hooks.json`, `.cursor/hooks.json`, `.opencode/plugins/keep-going.js`. `factory create p2 --host codex` gave "error: unknown flag --host". | Keep. |
| D068 | One engine, one adapter per host | STALE | The rule holds (ENG:6-8), but the text is out of date: "adapters `claude.mjs`, `codex.mjs`" and "Cursor CLI (F003) is not in this pass". `HOOKS/cursor.mjs` ships. Duplicate of D040. | Supersede D040 and D068 with one entry that names four adapters. |
| D069 | Codex hook trust is the user's step | FOLLOWED | AG:28-29; `.codex/hooks.json:2`; `HOOKS/codex.mjs:15` (budget 6). No `--dangerously-bypass-hook-trust` in the template or CLI (grep: nothing). | Keep. |
| D070 | The .factory name stays | FOLLOWED | CLI:149 `const HOME = ".factory"`. Duplicate pair with D043. | Keep this one. |
| D071 | App usability round (M7) | STALE | Request list for M7. "Password-manager extension" is cancelled by D075. The icon is decided in D075 and D080. Artifacts page: D130, D132. | Retire. |
| D072 | OpenCode runs the engine inside its own binary | UNCLEAR | Followed: ENG:38-41 `jsRuntime`; AG:30-32. Not clear: "the plugin never waits on that call", yet `.opencode/plugins/keep-going.js:65` is `await client.session.prompt(...)` (since commit 0cf1233, the F004 commit itself). It is the last statement, so nothing depends on it. A live OpenCode run is needed to prove it. | Reword the sentence to match the code, or prove it live. |
| D073 | goal done is the agent's end of a goal; pause is the user's stop | FOLLOWED | ENG:142-144 (pause), ENG:176-177 (goal marker); AG:71-79; test `TEST/stop-hook.test.mjs:84`. Scratch `goal done` wrote progress.md. | Keep. |
| D074 | Tickets are vertical slices, never layers | FOLLOWED | `SK/harness-cli/SKILL.md:201-203`; `SK/grill/SKILL.md:54`. | Keep. |
| D075 | M7 answers from the plan review | VIOLATED | "The agent still never reads that file" (`.factory/credentials.md`). Now AG:316-319: the agent writes a pasted secret there and may "Read a value only to use it". D107 says it "replaces the rule that agents never write credentials.md" but did not supersede D075. The rest is app scope (icon, artifacts toggle). | Supersede D075 without the credentials sentence, or retire it (D080, D107, D130 cover the rest). |

## Conflicts between live decisions

1. D017 vs shipped engine and its test (see VIOLATED). No live decision records the B030 change.
2. D075 vs D107: the agent never reads `credentials.md` vs the agent stores and uses secrets there.
3. D016 vs D105: "verify was removed, the CLI owns work state only" vs "verify run executes each check".
4. D016 and D134 ("guidelines, not gates") vs the `goal done` refusal that D108's test relies on (`stop-hook.test.mjs:129`).
5. D010 ("never an enforcer") vs D042 ("the enforcement half ... cannot decline a Stop hook").
6. D041 ("all four hosts in the first pass") vs D065 and D068 ("Cursor is not in this pass").
7. D065 ("no liveness detection") vs D126 and D129 and AG:54 (30-minute heartbeat, usage-limit hand-off).
8. D049 ("production deploys always wait for a human") vs D051, D083 and D094 ("build and deploy authorizes the release without another routine approval").
9. D056 ("no factory session touches Orbit") vs D083 and D101, and MEM:879.
10. D052 ("over Tailscale") vs D057 (CloudFront link) and MEM:831 ("No Tailscale").
11. D009 ("one blind pass per ticket is guidance", "a quiet verifier ... work continues") vs D048 (never per ticket) and D064 (collect results before the end).
12. D071 (password-manager extension) vs D075 (no password manager).
13. D019 (short always-loaded list) vs D140 (ships `parallel-agents`, which is listed).
14. D049, D051, D052, D058 (a live runner) vs D113 ("no cloud runner to configure").

## Limits of this audit

- No full test suite and no build ran. Test names and lines are cited; they were not run here.
- No live Codex, Cursor or OpenCode session ran. Host claims rest on code and test files.
- Orbit, the runner and the app (D049-D063, D071, D075 app parts) are outside the harness. Those rows rest on repo files and other memory entries.
