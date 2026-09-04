---
id: M4
title: The software factory, phase 1
requires: [F015, C002, F016, C003]
---

## Goal

An Orbit ticket becomes work on a cloud machine and comes back as a verified feature with its
proof attached, and the user answers only what nobody else can.

## Ships when

- [ ] The user files one ticket in Orbit, for Orbit, closes the laptop, answers one question in
      the ticket, and finds the ticket in review with a screenshot of the change on staging
      attached, a plain summary, and the session's cost in one line.
- [ ] The user can open the machine's session in a browser and type into it.
- [ ] A blocker (access, credential, environment, the spend cap) reaches the admin inbox, never
      the requester.
- [ ] Production is promoted only after a human comments ship.

## Why

Decided on 2026-09-03 on the plan page `.lavish/software-factory-plan.html`, after three research
passes (`.factory/artifacts/research-*.md`). Decisions in `.factory/memory.md`.

## Parked findings

- `factory update` does not add `.factory/config` to a project that predates it; missing reads as
  local, so nothing breaks, but an admin has to create the file by hand to flip a project to cloud.
- The outbox gets two `question` lines when the agent tries AskUserQuestion and then runs
  `ticket wait`; the bridge dedupes on text.
- The runner's role was denied every ECR call while its inline policy allowed them and the
  simulator agreed. Attaching the AWS-managed AmazonEC2ContainerRegistryPowerUser policy made the
  same calls succeed within a minute, so something in the account honours managed policies for ECR
  and not inline ones. Kept the managed policy. The question of what does that stays with the
  account's admin.
- Orbit's production tasks are ARM (Fargate Graviton). The x86 runner built and pushed an x86
  image that ECS could not pull; the old image kept serving. A deploy step for Orbit from the
  runner needs an ARM build path: a Graviton runner, or buildx with emulation.
- Night proof, 2026-09-03, on the Mac against production Orbit: the whole loop ran. Findings:
  the bridge posts one "In review" and one "Done" comment per harness ticket, eight comments for
  one Orbit ticket - aggregate per Orbit issue; evidence reaches Orbit as text lines because no
  upload action exists yet (F017 gap 4); OpenCode asked its question through its own picker, which
  no hook catches, and the silence rule was the net; OpenCode never ran `factory report`, so no
  progress bullets reached Orbit, only status lines; only one of four tickets got screenshots.
- ORBIT-1 (attachment upload), night of 2026-09-03, OpenCode on a free model: three harness
  tickets, done in 25 minutes, typecheck 0, 71 actions registered, 372 unit tests green, a real
  CLI transcript as evidence. Three misses: the agent never pushed (I pushed); its feature commit
  swept the harness's own `.factory/` files into Orbit's branch; the evidence file carried the
  Orbit key, not the harness ticket id, so it did not link itself and Orbit saw "none listed".
  Verified sound at 23:15: 207 integration tests green when run alone.
- The bridge's silence rule counts ten minutes from the last outbox line, so it fires on a session
  that is busy building its first ticket (ORBIT-3 at 23:09, four minutes after pickup). Count from
  the later of pickup, last outbox line and last pane change.
- On ORBIT-3 the agent moved its tickets straight from todo to done, skipping in-progress and
  in-review, so the bridge posted no "In review" comment and the evidence auto-link on the review
  move never ran. The CLI allows the jump; the agreement says to move at each real state.
- The agent committed the harness's `.factory/` files and the `./factory` shim into its first
  branch; switching branches later removed the shim from the checkout, its own harness commands
  failed, and it stopped with four tickets open. The bridge's nudge failed the same way. The
  bridge now calls `.factory/cli.mjs` directly; the checkout should track the harness files on
  main before the factory branches from it, or ignore them, never commit them on a feature branch.
- OpenCode asks through a multi-step picker on screen (tab through questions, enter confirm,
  enter submit). No hook catches it, and the bridge only notices it as silence after ten minutes.
  Twice tonight a person had to press Enter on the "Recommended" option. The bridge should read
  the pane for the picker's own words, post the question to the ticket at once, and in cloud mode
  take the option marked Recommended when one exists, saying so on the ticket.
- 2026-09-04: the factory session and the user's own Claude session shared one checkout (`Projects/orbit`). The factory ran `git stash`, `git checkout main`, `git pull`, `git stash pop` under 47 uncommitted files, took port 3000 with its own dev server, and ran the integration suite against the same test database. The cloud-mode hooks then refused the user's session too: `cloud-guard` blocked a shell command for a Tailwind class named `truncate`, and `cloud-question` blocked `AskUserQuestion` while the user was at the keyboard. The keep-going hook nudged the user's session about the factory's tickets. Cost: about 40 minutes of recovery, no lost work. Fix candidates: the factory must own its clone (a dedicated worktree or clone per project, never the user's working checkout); `cloud-guard` must match SQL statements, not the bare word `truncate`; cloud mode must be scoped to the factory's session, not the directory.
- 2026-09-04: `factory uninstall --force` removed Orbit's own `CLAUDE.md`. The file held one line, `@AGENTS.md`, and the "only import lines" rule read that as the harness's file. It was tracked, so `git checkout` brought it back; an untracked one would be lost. The rule must match the harness's own import (`.factory/working-agreement.md`) and nothing else. The same run left `.claude/settings.json`, `.claude/output-styles/simple-english.md` and `.githooks/` behind, which were removed by hand.
- 2026-09-04: a project's board cannot ride in the project's own repo when the project is somebody else's code. The Orbit factory clone keeps `.factory/`, `factory`, `.claude/`, `.githooks/` and `CLAUDE.local.md` out through `.git/info/exclude`, so the board is not versioned there. The harness needs a supported way to hold a board beside a repo, not inside it.
- 2026-09-04: a bridge with a fresh state re-typed TODO-1 and TODO-3, both already in review, into the runner's session. Fixed the same day: pickup now skips IN_REVIEW as well as DONE. The mapping state still lives on one machine, so a second bridge on the same project is a second worker, not a standby.
- 2026-09-04: Claude Code's first run on the runner stops at a theme picker and a login picker before any prompt. A brief typed into that screen is lost. `factory-session` must wait for the prompt line before the bridge counts the session as ready.
- 2026-09-04: the evidence auto-link matched a file of another project's board that was copied under `.factory/artifacts/` (Orbit's own `F018-...md` linked to this board's F018). Ids are only unique inside one board, so a copied board must never sit under artifacts; it now lives in `.factory/archive/`. The auto-link needs a rule for that, or artifacts needs a way to mark a folder as not evidence.
