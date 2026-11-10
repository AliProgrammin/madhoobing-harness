# Audit 2026-11-10 - decisions D080 to D144 and the memory mechanics

Read-only audit. Paths are relative to the repository root. `T` = `madhoob-harness/templates/basic`.
`UI` = `madhoobing-harness-ui`. `CLI` = `madhoob-harness/bin/factory.mjs` (byte-equal to
`.factory/cli.mjs`, checked with `cmp`).

Not checked: AWS and the cloud runner (no access used), the film files (not in this repository),
the full test suite and builds (not run, by the brief). Each app verdict is from source and test
names, not from a running app.

## Counts

| Verdict | Count | Ids |
|---|---|---|
| FOLLOWED | 22 | D084 D085 D086 D089 D095 D096 D103 D105 D107 D108 D109 D111 D113 D126 D127 D130 D131 D132 D134 D139 D140 D141 |
| VIOLATED | 4 | D080 D129 D138 D143 (each one in part) |
| STALE | 18 | D081 D083 D090 D091 D092 D093 D094 D097 D098 D099 D100 D101 D106 D110 D112 D114 D115 D128 |
| DUPLICATE | 1 | D102 (twin D103) |
| UNCLEAR | 3 | D088 D125 D144 |
| Total | 48 | Index lines 81 to 128 of `.factory/memory.md` |

## Table

| Id | Title | Verdict | Evidence | Proposed action |
|---|---|---|---|---|
| D080 | The in-app mark and the web favicon are the whole Dock icon | VIOLATED in part | Followed: `UI/scripts/make-icon.mjs:44-48` writes `mark.png` and `favicon.png` from the Dock icon; `UI/src/renderer/src/icons.tsx:2,48-49` uses it. Violated: the decision says "One icon everywhere", but the web sign-in and setup pages draw an old purple prompt mark as inline SVG: `UI/src/server/pages.ts:27` (`const MARK = <svg ... fill="#6B5CFF"`) and `:41`. | Replace the SVG in `pages.ts` with the octopus mark, or narrow the decision text to "top bar and favicon". |
| D081 | One cloud Harness setup, the user's own, shared with a colleague | STALE | About the cloud runner. D113 (`.factory/memory.md:725-727`) says the runner is likely destroyed. | Retire, after the user confirms that the runner is gone. |
| D083 | The runner ships Orbit to production from main on the user's ship | STALE | Same runner. `factory-bridge/orbit-release` stays in the repository as the record. | Retire with D081. |
| D084 | Optional project panels start closed | FOLLOWED | `UI/src/renderer/src/components/Workspace.tsx:37` (`notes` false), `:40` (`source` false), `:57` (`setSource(false)` on project change). Checks: `UI/scripts/handy-check.mjs:38`, `UI/scripts/source-control-check.mjs:70,136`. | Keep. Merge D085 into it (see D085). |
| D085 | Source Control starts closed beside the board | FOLLOWED, overlaps D084 | Same lines as D084. `Workspace.tsx:148,170`. The "starts closed" half repeats D084. | Supersede D084 and D085 with one entry. Frees 1 line. |
| D086 | Keep the Lavish experience while fixing Codex feedback | FOLLOWED, one-off | `T/.factory/hooks/codex-lavish.mjs:1-2`: "reads only host tool receipts. It never polls Lavish ... or types into a TUI". The repair is done. | Retire. The constraint is in the hook comment and in D004. |
| D088 | Global Codex Lavish repair preserves Claude | UNCLEAR | A one-off repair of this Mac. The test `madhoob-harness/test/codex-lavish-global.test.mjs` exists; I did not run it. The personal Codex wiring is outside the repository. | Retire. It is not a product rule. D004 covers "preserve the working host". |
| D089 | Show full URLs in Codex replies | FOLLOWED, not a harness rule | `~/.codex/AGENTS.md:3-8` carries the rule. Nothing in the harness template carries it, and the decision asks for personal instructions only. | Retire here. It lives in the personal Codex file. |
| D090 | Cloud work account and production trial are approved | STALE | One-off approval for the runner trial. Runner gone (D113). | Retire. |
| D091 | Contracts production setup is approved | STALE | Runner gone (D113). Ticket `C015` is still in `todo` and names runner `i-0818afbc262c8dc99` (`.factory/tickets/todo/C015-...md:3,27`). | Retire. Cancel C015 or rewrite it. |
| D092 | Restore Orbit after the cloud deployment trial | STALE | One-off trial step, 2026-09-08. | Retire. |
| D093 | Orbit cloud trial must use the deployed source | STALE | One-off trial step. The lesson lives in the skill `.claude/skills/cloud-release-proof/`. | Retire. |
| D094 | Cloud is an interactive workspace with approved deployment | STALE | One-off plan approval for the runner. The lasting part (interactive work is `mode: local`, also on a remote machine) is in `T/AGENTS.md:82-85`. | Retire. |
| D095 | Marketing template reuses the shared harness | FOLLOWED | `madhoob-harness/templates/marketing/.template.json` (`"type": "overlay", "base": "basic"`); Lavish is not required: `templates/marketing/.claude/skills/grill/SKILL.md:35`. No "batelco" or "beyon" word in the template (word grep, 0 hits). | Keep. Merge with D096. |
| D096 | Marketing template starts general and covers all marketing | FOLLOWED | `templates/marketing/README.md:9` "No company details are prefilled"; 50 marketing skills in `templates/marketing/.claude/skills/`. D096 says it "clarifies D095". | Supersede D095 and D096 with one entry. Frees 1 line. |
| D097 | Create a general marketing workspace on the Desktop | STALE | `ls /Users/alihussain/Desktop/marketing` -> "No such file or directory". `Desktop/my-marketing` exists. A one-off task. | Retire. |
| D098 | Cloud Claude launchers use bypass mode | STALE | Files follow it: `factory-bridge/ccp:2`, `ccw:6`, `yas:9` (`claude --dangerously-skip-permissions`). The runner is gone. | Retire with the cloud group. |
| D099 | Orbit deployment skill stays on the cloud runner | STALE | No `orbit-release` skill in `T/.claude/skills` or `templates/marketing` (grep, 0 hits). Runner gone. | Retire. |
| D100 | Each cloud project gets a Git-ignored deployment skill | STALE | Runner gone; no cloud project exists. | Retire. |
| D101 | Cloud Harness lists only Orbit | STALE | A list on the runner. Runner gone. | Retire. |
| D102 | Milestone filters before named scopes | DUPLICATE of D103 | D103 repeats "named scopes remain outside" and widens the filter to several milestones. | Supersede D102 and D103 with one entry. Frees 1 line. |
| D103 | The board supports multiple milestone selections | FOLLOWED | `UI/src/renderer/src/store.ts:21` (`milestoneFilters: Record<string, string[]>`), `UI/src/renderer/src/components/BoardPanel.tsx:127-130`. | Keep (merged with D102). |
| D105 | The verify receipt command runs the checks itself | FOLLOWED | `T/AGENTS.md:38-39`; CLI `:4667-4736` (runs each check, writes the receipt), help at `:5959-5962`. | Keep. |
| D106 | Close the old herdr sessions and start fresh ones | STALE | One-off for one install. Hashed names are in `UI/src/core/session-identity.ts:14-16`. | Retire. |
| D107 | Agents may store secrets in credentials.md | FOLLOWED | `T/AGENTS.md:316-320`; `T/.githooks/pre-commit:16`; `T/gitignore:21`. The entry cites "D094, D159" of other projects; here D094 is a different decision and D159 does not exist. | Keep. Fix the two foreign ids in the text. |
| D108 | Continue means all active milestones | FOLLOWED | `T/AGENTS.md:47-48`; CLI `:4592-4608`. | Keep. |
| D109 | The main agent picks subagent models | FOLLOWED | `T/AGENTS.md:132-133`. Model-name grep over the CLI, the agreement, hooks and `T/.claude`: 0 hits. | Keep. |
| D110 | M12 scope and roll-out | STALE | `./factory milestone list`: "M12 ... 24/24 done complete". A one-off scope record. | Retire. |
| D111 | Project files and previews live on a separate content origin | FOLLOWED | `UI/src/server/index.ts:42-43` (content port and origin), `:759` (the files server refuses each upgrade), `:821`. Test file `UI/test/web-content.test.ts` (not run). | Keep. |
| D112 | Restore the app's harness files and fix the false durability warning | STALE | Both parts are done: CLI `:675-680` uses `git check-ignore`; test `madhoob-harness/test/factory.test.mjs:2157` (B048). Note: `UI/.factory/version` is 23 and the root is 30. | Retire. |
| D113 | No cloud runner to configure | FOLLOWED | `factory-bridge/README.md:374-375` holds the dropped setup. This entry is the anchor for the cloud retire group. It says "likely destroyed", not "destroyed". | Keep. Ask the user to confirm, then record it as fact. |
| D114 | Do not close or reinstall the app without the user's go | STALE as written | It names one moment (2026-10-03, the M14 build). M14 is complete, and D138 records the go of 2026-11-04. The lasting rule lives in `.claude/skills/app-harness-bundle/SKILL.md:38-39`. `.claude/skills/mac-runtime-access/SKILL.md:29` says "quit Harness" with no word about the go. | Supersede with one standing line: "Never quit or reinstall the app without the user's go". Add the condition to `mac-runtime-access`. |
| D115 | Harness motion film brief | STALE | D125 says "all film decisions in one place" and "Replaces D116-D124", but D115 stayed live. The two disagree: D115 = 60-75 s, "built in free time"; D125 = 50 s, "No 'built in my free time'". | Retire D115 (or supersede into D125). |
| D125 | Octa Harness showcase film | UNCLEAR | No film file in this repository (`*film*` glob: no match). A one-off deliverable, not a harness rule. | Retire, or move it to the film project's memory. |
| D126 | A usage limit never stalls the work | FOLLOWED | `T/AGENTS.md:60-64`; CLI `:5445-5486`; `T/.claude/settings.json` StopFailure `rate_limit`; `T/.factory/hooks/codex.mjs:54-64`; `T/.opencode/plugins/keep-going.js:29-33`; tests `madhoob-harness/test/stop-hook.test.mjs:575-639`. | Keep. |
| D127 | Board and terminal split collapses | FOLLOWED | `UI/src/renderer/src/fold.ts:4` (`'board' | 'dock' | null`), `Workspace.tsx:74-75,145,174`; test file `UI/test/fold.test.ts` (not run). | Keep. |
| D128 | Usage-limit hand-off plan approved | STALE | A plan approval. F053 and F055 are in `.factory/tickets/done/`. D126 and D129 keep the rules. | Retire. |
| D129 | A freed ticket returns to its own session | VIOLATED by the agreement | CLI follows it: in a temp project, session sA took F001, ran `session limited`, then `next` as sA returned `"item": "F001" ... "reason": "F001 is already in in-progress; finish it"`. The agreement says the opposite with no condition: `T/AGENTS.md:63-64` "When the limited session runs again, it does not take the ticket back. It takes other free work." The CLI help (`:5998`) has the condition ("a ticket another session took is held there"). No test covers the give-back case; `stop-hook.test.mjs:607` covers only the takeover case. | Change `AGENTS.md:63-64` to: "After another session took the ticket, the limited session does not take it back." Add the missing test. |
| D130 | Artifacts sort and age filter | FOLLOWED | `UI/src/renderer/src/artifacts.ts:20-38` (6 orders, 4 age chips); `ArtifactsPanel.tsx:164,168` (remembered per project). F056 is still in review. | Keep. Drop the "not rebuilt until go" sentence when it is no longer true. |
| D131 | Pages open in the app browser, enforced | FOLLOWED | `UI/src/core/opener.ts:19-33` (wrapper: url, html, htm, svg, pdf -> `browser.url`, else `/usr/bin/open`), `:80-83` (`BROWSER`, `PATH`); `UI/src/core/herdr.ts:59-60`. F057 is still in review. | Keep. |
| D132 | Artifacts read the whole project | FOLLOWED | `UI/src/core/files.ts:7` (SKIP), `:188-194` (VIEWABLE, OUTPUT, whole-project walk). Small gap: "Office files" means `.docx` and `.xlsx` only; `.pptx` is not in VIEWABLE. | Keep. Decide on `.pptx`. |
| D134 | Guidelines, not gates: no new hooks | FOLLOWED | `git log --since=2026-11-03 --diff-filter=A -- T/.factory/hooks T/.githooks`: no new hook file. The only hook commits since are the target work in `engine.mjs` (F064, B056, B057), which D138 allows. `T/.claude/settings.json` has the same PreToolUse pair as before. | Keep. |
| D138 | Agent setup audit: scope, order, rollout, speed and the v27 install | VIOLATED in part | Followed: project.md import and priority order (`T/AGENTS.md` "Instruction priority" item 5); the three short rules; `T/.claude/skills/red-team-review/SKILL.md:4` (`disable-model-invocation: true`); judge is `optional: true`. Violated: "red-team-review ... ships in every project". A fresh `factory init` installs `.claude/skills/red-team-review` and `.claude/agents/red-team-reviewer.md`, but this repository (version 30) has neither: `ls .claude/skills/red-team-review` -> "No such file or directory"; `git log --all -- .claude/skills/red-team-review .claude/agents` is empty; `node madhoob-harness/bin/factory.mjs update --dry-run .` lists both as files it would add and "AGENTS.md rewritten". | Run the update from `madhoob-harness` on this repository. Split D138: keep the standing rules, retire the one-off scope, order and v27 parts. |
| D139 | A UI gets a mock at once, before approval | FOLLOWED | `T/AGENTS.md` "Questions and defaults" ("A mock is local ... Build it at once, without approval"); `T/.claude/skills/grill/SKILL.md:50-52`; `T/.claude/skills/design-mock/SKILL.md:3`. No "offer a mock" wording left (grep, 0 hits). | Keep. |
| D140 | Agent speed plan H1-H5 approved | FOLLOWED | H1 CLI `:5120,5280`; H2 `T/.claude/skills/parallel-agents/`, `factory slot`; H3 `T/.factory/config` (`heavy:`); H4 `T/.factory/project.md` "## Known red checks"; H5 `T/AGENTS.md` "Machine load". `./factory milestone list`: M17 6/6 done. | Keep the rule "speed never weakens proof". The plan part can go. |
| D141 | memory.md has an index, retire and an archive | FOLLOWED | Temp-project run: `add`, `supersede`, `retire`, `show` on archived ids all worked; a second supersede or retire of a dead id is refused with exit 2. Here: `./factory memory list` -> "120 live of 144 entries, cap 120". | Keep. |
| D143 | Heavy checks run on dev or staging first, else in the laptop queue | VIOLATED in part (this repository) | The agreement follows it: `T/AGENTS.md` "Machine load"; CLI version note `:1730`. But D143 says "`.factory/project.md` names where each heavy check runs", and this repository's `.factory/project.md` is 7 lines with no `## Checks` section. The template has the section (`T/.factory/project.md` "Where each heavy check runs"). `UI/` has no `.factory/project.md` at all. | Fill `## Checks` in `.factory/project.md` for the harness tests and the app e2e. |
| D144 | Codebase hygiene: plan an audit, a prune rule, a retire rule and session grading | UNCLEAR | The plan page exists (`.factory/plans/codebase-hygiene.html`). No ticket or milestone holds the work (grep of `.factory/tickets` and `.factory/milestones`: no hit for `factory audit`, prune or hygiene). The CLI has no `audit` or `prune` command. The retire-removes-code rule is not in `T/AGENTS.md`. Part (3) and (4) are in other projects and were not checked. | Open the tickets, or record that the plan waits on the user. |

## Retire candidates (not product rules any more)

- Cloud and Orbit, after the user confirms D113: D081 D083 D090 D091 D092 D093 D094 D098 D099 D100 D101 (11 lines).
- One-off tasks that are done: D086 D088 D097 D106 D110 D112 D128 (7 lines).
- Films: D115 D125 (2 lines).
- Personal preference kept outside the harness: D089 (1 line).
- Merges through `supersede`: D084+D085, D095+D096, D102+D103 (3 lines).
- Rewrite as a standing rule: D114. Split: D138.
- Total: about 24 of the 48 lines in this range.
- Outside my range but the same kind: D049 to D063 are also about the Orbit factory and the runner.

## Memory mechanics

Checked and correct:

- Index against entries: 120 Index lines, 120 `### D` entries, same ids, same dates, same titles (script diff: no mismatch).
- Live plus archive: 120 + 24 = 144; each id from D001 to D144 is in exactly one file.
- Each `Superseded by:` in the archive names an existing id (D134 D139 D141 D085 D080 D083 D091 D140 D125 D135 D136 D137 D138 D143). The chain D133 -> D135 -> D136 -> D137 -> D138 ends at a live entry.
- Each `Supersedes:` in the live file names an archived id. No dead marker stays in the live file.
- `./factory memory show D079` prints the archived entry with "Superseded by: D080". `show D999` fails with exit 2.
- No archived decision is still stated as a rule in the agreement or the shipped skills (checked D025 offer-a-mock, D077, D079 head crop, D082 `factory-door`, D142).

Defects:

1. The Index is full, so the next decision cannot be recorded. `./factory memory list` -> "120 live of 144 entries, cap 120"; CLI `:5280-5281` refuses `add` at 120 (`memory-index-full`). The agreement says "record it at once". The next `memory add` fails until one entry is retired.
2. D129 against the agreement (see the table).
3. D115 was replaced by D125 and never superseded.
4. The shipped CLI cites this repository's decision ids to every project: `factory help goal` says "(D108)" (CLI `:5956`), and comments cite D105, D108, D135 and D104 (`:3112, :4592, :4667, :5118`; D135 and D104 are archived). In another project D108 is a different decision.
5. Decisions cite ids of other projects as if local: D107 "(D094, D159)", D110 "orlan D071 and Agentic-lab D184 and D197".
6. The Index header says "newest last", but the dates go back at 7 places (for example D006 2026-09-05 then D008 2026-08-19). The order is by id.
7. `# Try it yourself` (`.factory/memory.md:811-880`) holds about 70 lines on the runner, the bridge and CloudFront that D113 calls gone. A session that reads it gets dead urls and instance ids.
8. Agreement rules with no memory entry (grep of both memory files, 0 hits): the Unslop pass, "Credentials grant access. They do not grant scope", the 30-minute heartbeat, pixel perfection, `nice` and the worker cap, "Surgical changes". These came from version changes, not from a recorded user decision.
9. This repository cannot refresh its own harness files: `./factory update --dry-run` -> "skills, subagents, hooks ... were left alone: .factory/cli.mjs has no copy of them to refresh from". The run from `madhoob-harness` is required, and it was not done for red-team-review (see D138). Hooks and the installed skills equal the template (`diff -rq`: no difference); `.claude/settings.json` differs.
10. Cosmetic: `./factory skills` prints "learned app-harness-bundlefrom C029" with no space.

## Confidence

- High: the memory mechanics, D129, D138, D143, D115, D080 (commands run and files read).
- Medium: the app verdicts (source and test names only; no test run, no running app).
- Low: the cloud group. The verdict rests on D113, which says "likely". I did not look at AWS.
