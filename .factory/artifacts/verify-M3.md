# Verify M3 - answer while present, approve once, walk away

Verified 2026-09-02 against the shipped files in `madhoob-harness/templates/basic/` and the CLI at
`madhoob-harness/bin/factory.mjs`. Nothing under `.factory/tickets/`, `.factory/milestones/`,
`.factory/memory.md` or git history was read. Line numbers below are from the shipped files.

Checks run:
- `npm test` in `madhoob-harness/` - 242 pass, 0 fail, exit 0.
- Scratch projects `vm3`, `vm4` made with `factory create`, plus a copy of
  `/Users/alihussain/Documents/Projects/igrafx-trial` named `igx`, all under the scratchpad.

## Ships when 1 - grilled to the end while the user is present

PASS.

- `templates/basic/AGENTS.md` lines 133-137: step 1 "Grill and agree" says grill, research and
  "check the access the work needs", grill again, ask the rest in one batch, then the plan page
  and "one approval".
- `templates/basic/.claude/skills/grill/SKILL.md` runs in that order: step 1 grill (19-33),
  step 2 research with the access check at 46-52 ("Try each one now. A missing one is a question
  for the user pile"), step 3 grill again (54-61), step 4 ask once (63-71), step 7 plan page and
  "This is the one approval, and it comes at the end of grilling, not as a second stop later"
  (94-97).
- `templates/basic/.claude/skills/plan-review/SKILL.md` lines 53-54: "One stop, not two. When
  the `grill` skill ends with this page and the user's go, that is the one approval. Do not show
  a second plan page after grilling for the same work." It says it must not add a second stop.
- Note: the same skill's description (line 3) still says "Use before implementing any change
  big or small, after grilling a requirement". That sentence invites a page per change. The
  body denies it at 53-54. Listed under contradictions below.

## Ships when 2 - one handoff line, and no later stop for a question grilling could have asked

FAIL - the rule is stated, and the same agreement states the opposite without scoping it.

What holds:
- The exact line `Grilling done. Moving to implementing.` is in `AGENTS.md` line 137 and in
  `grill/SKILL.md` line 101 (fenced, "print exactly this line").
- The do-not-stop rule is in `AGENTS.md` lines 141-144 and `grill/SKILL.md` lines 104-106, both
  with the same escape: a question that truly could not have been asked goes through
  `./factory ticket wait`.
- `./factory ticket wait F003 "need the API key"` works: `next` then returns `action: stop`,
  reason "Nothing unblocked. F003 waits on you: need the API key", and the hint says the move
  clears the wait.

What breaks it:
- `AGENTS.md` lines 61-62: "Asking the user a question ends your turn. Take everything else on
  the board first, and once the answer is the only thing left, ask it and stop: their reply is
  what starts you again." This is not scoped to before the handoff. After the handoff line the
  user is gone, and lines 141-144 say the same event goes through `ticket wait`. An agent can
  follow either paragraph.
- `AGENTS.md` line 81: "Where something is unclear, stop and name what is confusing." Same
  problem, same file.
- `harness-cli/SKILL.md` lines 70-76 "Where you genuinely stop and ask": "Ask, get an answer,
  then carry on with the loop." No mention of `ticket wait` or of the handoff.
- `AGENTS.md` line 131: "Everything else starts at step 2." Work that skips grilling never
  prints the handoff line, so the "After the handoff line" rule at 141 never starts for it and
  the user gets no signal that they can leave.

## Ships when 3 - a plain progress report per finished ticket

PASS.

- `factory help` lists `report     Tell the user where their request stands, in a few plain
  bullets. Run it when a ticket lands in done.` `factory help report` details it.
- In `vm3`: `ticket move F001 done --json` returned hint
  `Report to the user: ./factory report --ticket F001 "<what they asked for, in their words>"
  "<what works now>" "<what comes next>". The board is empty - ./factory next has the close-out.`
  With another ticket open the hint ends `1 ticket still open - then run ./factory next in the
  same turn.`
- `factory report --ticket F001 "a login page" "You can log in now." "Password reset comes next."`
  printed:
  ```
  ## 2026-09-02 12:03 - F001
  You asked for: a login page
  - You can log in now.
  - Password reset comes next.
  ```
  and `.factory/progress.md` holds the same text. A second report landed above the first
  (file lines 5-8 newest, 9-12 older), under a fixed header at lines 1-3. `--json` returns the
  same `text`.
- `report` with no arguments exits 2 with a usage line.
- In `vm3` after `git init`: `git check-ignore -v .factory/progress.md` exits 1 (not ignored).
  `templates/basic/gitignore` ignores only `.factory/state/`, `.factory/credentials.md` and
  binary captures. Running `.factory/hooks/board-commit.mjs` after a report made commit
  `board: progress`.
- `AGENTS.md` lines 35-38 tell the agent to run it when a ticket lands in done.
  `harness-cli/SKILL.md` line 33 puts it in the loop and lines 46-52 explain it, newest first,
  committed by the Stop hook.

## Ships when 4 - existing projects receive the changed agreement and skills through `factory update`

PASS at the mechanism, with one real limit named below.

- Mechanism, `bin/factory.mjs` lines 1998-2019 (`refreshAgreement`): the agreement body with
  the skills region stripped is compared to the shipped one; equal is `already-current`; a
  sha256 in `PRIOR_AGREEMENT_HASHES` (lines 1698-1717) is `refreshed`; anything else is
  `kept-yours` and never overwritten. Skills: every harness skill whose files differ from the
  template is rewritten (proved: an edited `grill/SKILL.md` in `vm3` was rewritten; `igx` got
  grill, plan-review, harness-cli and verify refreshed). `test/factory.test.mjs` line 2795
  proves a prior-hash agreement is refreshed and its skills region re-rendered.
- Fresh project `vm4` (create, git init, hooksPath set): `factory update .` prints
  `... already has this harness's CLI and skills`; `--json` says `updated: false`, every surface
  `already-current`, `agreement: already-current`.
- `factory next --peek --project .../igrafx-trial` prints:
  `harness behind: this project is on harness version 1 and the harness is on 5. Behind: the
  durability hooks (...); verification at boundaries rather than per ticket, and one agent for
  one small ticket; grilling while the user is present, with one approval and a handoff line;
  the progress report: factory report writes .factory/progress.md for the user. To catch up,
  run factory update from the harness at .../madhoob-harness, or reopen the project in the app.`
  `VERSION_NOTES` at lines 1312-1317 carry those four lines.
- Limit: on the `igx` copy, `factory update` refreshed the four skills and the CLI but reported
  `kept as yours: AGENTS.md` and `AGENTS.md diverges from what the harness ships - your words,
  so it stays; fold in changes by hand if a newer agreement matters`. That project edited its
  agreement after scaffold (it has sections such as "Precision and concision" and "Goal-driven
  execution" that no template ships), so the rule is applied as written. The consequence: its
  `AGENTS.md` lines 110-111 still say `1. **Interview** ... 2. **Plan** - present, wait for
  explicit approval`, while its refreshed `grill` skill says one approval and a handoff line.
  After the update `.factory/version` is 5, so `next --peek` no longer reports it behind, and
  the one-line divergence notice does not say what the newer agreement changed. A real older
  project with an edited agreement therefore keeps the old flow and is told so once.

## Contradictions between the agreement and the skills

1. Verification per ticket. `harness-cli/SKILL.md` line 31 puts `verify it, per the verify
   skill` inside the per-ticket loop, and lines 86-87 define `in-review` as "you are verifying
   it: the `verify` skill blind, browser QA where it is user facing". `verify/SKILL.md` line 22
   says "Not after each ticket." `AGENTS.md` lines 163-164 say "It does not run per ticket."
2. `verify/SKILL.md` line 99: "One blind pass per ticket is the norm." Contradicts its own
   line 22 and `AGENTS.md` 163-164.
3. Wait for the user after the handoff. `AGENTS.md` lines 61-62 ("ask it and stop") and line 81
   ("stop and name what is confusing") against `AGENTS.md` 141-144 and `grill/SKILL.md` 104-106
   (`ticket wait`, keep going). `harness-cli/SKILL.md` line 76 ("Ask, get an answer, then carry
   on") names neither mechanism.
4. Second plan page. `plan-review/SKILL.md` line 3 (description) "Use before implementing any
   change big or small" against its own lines 53-54 and `grill/SKILL.md` line 97.
5. Order of tickets and plan. `grill/SKILL.md` writes tickets at step 6 (84-92) and shows the
   plan at step 7 (94-108). `plan-review/SKILL.md` lines 113-119 end the session and then
   "Turn the agreed plan into tickets."
6. `review-gates/SKILL.md` (optional, off by default, lines 56-58) lines 10-16 and 49-52 stop
   for a product decision with "One sentence, then stop", and `harness-cli/SKILL.md` line 68
   makes a review gate a done-when for the loop. When a project turns it on, a product decision
   after the handoff stops the session instead of going through `ticket wait`. The skill never
   mentions the handoff or `ticket wait`.

## Other findings

- `factory update` text output on `vm3` and `igx` prints both `AGENTS.md rewritten` (the
  skills region) and `kept as yours: AGENTS.md` (the body) in one result. Both are true; a
  reader sees a contradiction. (`bin/factory.mjs` line 2128 and lines 2091-2096.)
- Once on `vm3`, `factory update .` in text mode listed `.factory/cli.mjs`, `.factory/version
  -> 5`, `factory` as refreshed directly after a `--json` run had said `cli: already-current`.
  Five later runs were stable (`updated: false`). `cliIsCurrent` (line 1372) compares file
  content, so I could not explain or reproduce it.
- `grill/SKILL.md` line 39 is a broken sentence ("- **The internet** what are similar things and
  how are they implemented best practices and so on") and duplicates line 44 "The web". Line 112
  ends "Grill the user to get the required details from him".
- `grill/SKILL.md` step 4 is titled "Ask the user once" (63), yet step 5 asks about a mock (78)
  and step 7 asks for the go (98). The user is present for all three, so the goal holds, but
  "once" is not what the skill does.
- `harness-cli/FORMATS.md` line 13: ids are "counted across all four folders"; six lanes exist
  (`cancelled`, `blocked`).
- `AGENTS.md` line 158-159 (Normal risk: "one review before it ships") does not say what a
  review is or who gives it; `verify/SKILL.md` line 22-23 calls it the ticket's proof. Not a
  contradiction, but undefined.
- `factory create` prints the `git config core.hooksPath .githooks` step for the user. When it
  is skipped, the first `factory update` sets it and reports `updated`, so a fresh project is
  not "current" until that step ran.

VERDICT: FAIL
