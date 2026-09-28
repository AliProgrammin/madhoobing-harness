# Harness audit - 2026-09-28

Read-only audit by four agents: the rules and skills, the hooks, the CLI, and the bridge and app.
Tests: `node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs` passed 458 of 458.
App: `npm run typecheck` exit 0, `npx vitest run` 111 of 111. Electron and Playwright e2e were not run.
No test covers any finding below. Line numbers are in `madhoob-harness/bin/factory.mjs` unless named.

## 1. Why agents park work that is not blocked (the orlan-claude case)

- No rule says that a question about order, priority or approach is not a blocker.
- `AGENTS.md:88`, `:153-156`, `:162-163` send "a decision the build uncovered" to `ticket wait`.
- `engine.mjs:249-252` calls "every remaining item has a recorded blocker" a legitimate stop, and names "a product decision" as a wait reason.
- `engine.mjs:199-203` allows the stop when `next` returns anything but `implement`. So ten `ticket wait` calls are the cheapest way to end a turn.
- Fix: one rule in `AGENTS.md` and the push text - order, priority and reversible choices are not blockers. Pick a default, record it with `memory add`, continue. Wait only the ticket whose Done-when cannot pass without the answer. Make `ticket wait` warn when the same text goes on more than one ticket.

## 2. Hooks

High
- H1 `engine.mjs:137` - in a pushed turn, any board move allows the next stop. One push gets one ticket move, then the agent can stop with work left. A test (`factory.test.mjs:3686`) asserts this.
- H2 `engine.mjs:99`, `:4086-4088` - `goal done` with no session name releases the stop for every session, and a named session can never clear it.

Medium
- M1 `engine.mjs:212-217` - own in-progress ticket gets one soft note, then never another push.
- M2 `:4143` - a session is pushed to finish another session's in-review ticket.
- M3 `claude.mjs:16,28-54`, `codex.mjs:19` - "took work" reads only the last 256 KB of transcript. Large tool output makes the hook allow every stop.
- M4 `cloud-guard.mjs:45-76` - lets through `git push origin +main`, `git push --delete`, `/bin/rm -rf`, `bash -c "rm -rf ..."`, `find ~ -delete`, `rm -rf .`, and more.
- M5 `cloud-guard.mjs:71-76` - refuses normal commands, for example `git commit -m "Truncate long titles"`, `grep -rn "DROP TABLE" src/`.

Low
- L1 `engine.mjs:187` - fallback retry runs a state-changing `next` on any failure.
- L2 `cloud-question.mjs:49` - can name another session's ticket.
- L3 `.codex/hooks.json:10` - relative hook path.
- L4 `verify-reminder.mjs:106-133` - wakes sessions that took no work.
- L5 `board-commit.mjs:44-66` - failed commit leaves `.factory` files staged.

## 3. CLI

High
- C1 `:3949`, `:3915` - `memory add` has no lock. 8 parallel adds kept 5.
- C2 `:3876`, `:3915` - `memory add` deletes any memory.md text outside its known sections.
- C3 `:3352` - `report` and `goal done` can delete progress.md text, and have no lock.
- C4 `:1784-1820` - `./factory uninstall --force` from inside a project leaves hooks wired to deleted scripts.
- C5 `:1838`, `:1845` - `uninstall --force` deletes a user-edited AGENTS.md or CLAUDE.md, and credentials.md without a warning.

Medium
- C6 `:2797` - a newline in a title injects frontmatter (a second F001), which makes the board ambiguous.
- C7 `:1014`, `:2859` - CRLF tickets lose title and owner. `next` then gives a person's ticket to an agent.
- C8 `:4088` - `next --session "x/../../../f"` deletes a file outside `.factory/state`.
- C9 `:1618` - `init` overwrites a user's own `./factory` file.
- C10 `cmdNext` - plain `next` ignores `FACTORY_SESSION`, so two sessions can take the same ticket.
- C11 `:3141-3160` - `ticket renumber` fails on the case it exists for, and renames files outside the board.

Low
- C12 `:4153` - `next` sorts B before C before F, not by creation. F1000 sorts before F999.
- C13 `:3872` - memory ids break after D999.
- C14 `:1583` - "behind" notes sort as text.
- C15 `:3855` - `verify run` exits 1, which help does not list.
- C16 - this repo's `.factory/version` says 19, but `.factory/cli.mjs` is already 20. The "harness behind" warning is false. `madhoobing-harness-ui` is on 14 and `project9-lxin-lklrg` is on 11.

## 4. Bridge and app (security first)

High
- S1 `madhoobing-harness-ui/src/server/index.ts:194-248` - `/files/...` serves project HTML and SVG on the app's own origin with no sandbox. A file an Orbit requester attaches can open `/ws`, write to terminals and read `credentials.md`.
- S2 `BoardPanel.tsx:353` - evidence markdown is not sanitized. An iframe to `/files/...` runs the S1 chain.
- S3 `bridge.mjs:401,432-453`, `session.mjs:36` - any Orbit user steers an agent that runs with `--dangerously-skip-permissions`. No author allowlist. Control bytes reach the terminal.
- S4 `outbox.mjs:33-41` - duplicate key ignores the codebase. Codebase B's F001 status never reaches Orbit.

Medium
- S5 `bridge.mjs:425-427` - one deleted issue stops all answer delivery.
- S6 `bridge.mjs:277-292` - one dead tmux session blocks pickup of all later issues.
- S7 `outbox.mjs:33-41` - a real second `in-review` or a repeated question is dropped.
- S8 `server/index.ts:282-299` - the preview proxy shares the app's origin.
- S9 `bridge.mjs:580-583`, `:515` - pane text and refused commands, which can hold secrets, are posted to Orbit.
- S10 `evidence-browser.sh:47-48` - the logged-in Orbit browser has open DevTools on 127.0.0.1:9333.
- S11 `shared/types.ts:4-5`, `core/factory.ts:75-90` - the app does not show `blocked`, `cancelled`, or `waiting-on`. Questions do not appear in "what needs you".
- S12 `bridge.mjs:478-482` - outbox lines with no ticket are dropped for good.

Low
- S13 `server/index.ts:142` - `projects:create` accepts `../x`.
- S14 `server/index.ts:550` - logout does not close open WebSockets.
- S15 `bridge.mjs:88` - ticket regex stops at 3 digits.
- S16 `BoardPanel.tsx:19` - blocker check is case-sensitive.
- S17 `bridge.mjs:431` - bot finds its own comments by display name.
- S18 `bridge.mjs:130` - `peekNext` has no timeout.
- S19 `lavish.ts:88` - `npx -y lavish-axi` is not pinned.
- S20 - AWS account, instance and CloudFront ids are committed. Not secrets.

## 5. Rules and skills

High
- R1 marketing template `AGENTS.md:91` refers to a "pipeline below" that it does not include, and its `verify` skill has no two-round limit.
- R2 `adopt/SKILL.md:75-79` writes memory in the retired format.
- R3 `lavish/SKILL.md` saves to gitignored `.lavish/`, opens the system browser, and offers `share` to a public host. It breaks "Pages stay on this machine".

Medium
- R4 `harness-cli/SKILL.md:11-12` says the CLI does not run checks. Lines 61-67 say `verify run` does.
- R5 `browser-qa/SKILL.md:35-37` - wrong `playwright-cli` screenshot and click syntax.
- R6 docs fall under both Simplified Technical English and unslop.
- R7 `AGENTS.md:80` - "no Co-Authored-By" is markdown only. `.claude/settings.json` does not turn attribution off.
- R8 `harness-cli/SKILL.md:95,269` - "take what next returns" has no goal scope.
- R9 `in-review` hint says "say what you need and stop", against the after-handoff rule.
- R10 nothing loads the memory Index at session start.
- R11 the agreement never says to put the ticket id in the commit subject.
- R12 any ticket move drops a pending question.
- R13 "original requirements" for blind verification means two things.
- R14 the global `~/.claude/CLAUDE.md` conflicts with the agreement on verification and plan mode, and the priority list does not rank it.
- R15 the marketing skills list has about 45 lines that say nothing.

Low
- R16 to R23: `verify` skill omits tenant isolation; no parking place for work with no milestone; "two places below" names one; session env var list misses `CODEX_SESSION_ID`; two claims hold only for Claude Code; `AGENTS.md` breaks its own writing rules (35 long sentences); `design-mock` says "open it" with no pointer to `browser`; missing `./` prefix and an empty `marketing-router` folder.

Bloat
- The "question after handoff means `ticket wait`" rule appears 7 times in `AGENTS.md`. The file is about 20.5 KB and loads every turn.
- The stop-hook push is about 12 lines, and most of it repeats `AGENTS.md`.
