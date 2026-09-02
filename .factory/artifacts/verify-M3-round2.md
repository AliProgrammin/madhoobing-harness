# Verify M3 round 2 - the grilling handoff and the verification boundary

Scope: `madhoob-harness/templates/basic/AGENTS.md`, every `.claude/skills/*/SKILL.md` (14 files, `review-gates` included), `.claude/skills/harness-cli/FORMATS.md`, and `.claude/output-styles/simple-english.md`. All paths below are relative to `madhoob-harness/templates/basic/`. I read each file in full.

Requirement under test:
1. After the one approval at the end of grilling, the agent prints one line: grilling is done, building starts.
2. After that line the agent never stops for a question grilling could have asked.
3. A question that truly could not have been asked then is recorded with `./factory ticket wait`, and the rest of the goal goes on.
4. Blind verification runs at a boundary (milestone end, or before a push), never per ticket.
5. The plan page is the one approval, never a second stop.

## A. The handoff line

The line is specified word for word, and the two places agree:

- `AGENTS.md` line 140: `` `Grilling done. Moving to implementing.` ``
- `.claude/skills/grill/SKILL.md` lines 100-102, in a code block: `Grilling done. Moving to implementing.`

`AGENTS.md` lines 133-134 also require the line when the grill cycle is skipped ("Everything else starts at step 2, and still opens with the handoff line"). No other file states a different line. Holds.

## B. Sentences that contradict the requirement

### B1. A review gate hands the session back, with no before/after handoff condition

- `.claude/skills/harness-cli/SKILL.md` line 44-45: "The only reply that hands the session back is `stop` - or a review gate, when this project has that skill on."
- `.claude/skills/harness-cli/SKILL.md` line 69: "**Done when:** `next` returns `stop`, or you have hit a review gate (if this project has them on)."
- `.claude/skills/harness-cli/SKILL.md` lines 103-105: "The one exception is a ticket sitting at a review gate, in a project that has that skill on: that one parks in `in-review` until the user answers."

These three say a gate ends the session or waits for the user, at any time. The same file, lines 77-79, says the opposite for the time after the handoff: "After it, the user is gone: record the question with `./factory ticket wait <id> "<what>"` and carry on with the rest of the goal. A gate that needs the user is recorded the same way." `.claude/skills/review-gates/SKILL.md` lines 15-16 and 48-50 agree with lines 77-79. So one file gives two opposite instructions for the same moment (a gate reached after the handoff). Contradicts requirement points 2 and 3.

### B2. Review gates: "then stop" with no handoff condition

- `.claude/skills/review-gates/SKILL.md` lines 54-55: "Say plainly which gate you are at and what you need: ... One sentence, then stop."

The "How to ask" section is unconditioned. Lines 48-50 just above say that after the handoff the gate is recorded and the work goes on. An agent that reads the section heading and its last sentence stops. Weak contradiction of point 2, because the preceding paragraph does qualify it, but the instruction itself does not.

### B3. Blind verification per ticket for high risk

- `AGENTS.md` lines 164-165: "**High** - security, tenant isolation, payments, destructive data work, or anything that touches production. Full blind verification."
- `.claude/skills/verify/SKILL.md` lines 24-25: "One ticket alone earns this skill only when it carries high risk by itself: security, payments, destructive data work, production."
- `.claude/skills/verify/SKILL.md` line 33: "A payment flow needs it even alone on a ticket."
- `.claude/skills/verify/SKILL.md` lines 26-27: "A ticket is verified against its own "Done when" lines."

These give a per-ticket blind verification path. `AGENTS.md` lines 167-168 say: "Blind verification runs at a boundary: a milestone end, or before a push. It does not run per ticket." The requirement says "never per ticket". `AGENTS.md` therefore disagrees with itself (line 165 versus line 168), and `verify` agrees with line 165. Contradicts point 4. Nothing in either file says a high-risk ticket counts as its own boundary, which would reconcile them.

### B4. Verify description: "always before telling the user something is done"

- `.claude/skills/verify/SKILL.md` line 3 (frontmatter description): "Use whenever stopping to confirm the work holds, at whatever scope carries the risk, and always before telling the user something is done."

Every ticket that lands in `done` is reported to the user with `./factory report` (`AGENTS.md` lines 35-38, `harness-cli/SKILL.md` lines 33-34 and 47-53). "Always before telling the user something is done" therefore means blind verification before each ticket's report, which is per ticket. The body of the same skill, lines 22-23, says "Not after each ticket." The description is what the skill index and the agreement's skill region show, so it is the line an agent sees first. Contradicts point 4.

### B5. Verify step 5 moves the work to `done` after the blind pass

- `.claude/skills/verify/SKILL.md` line 105: "**All verdicts hold** - park anything else it noticed, move the work to `done`, and say so, naming what ran."

In the boundary model, `milestoneComplete` fires on the last `ticket move ... done` (`harness-cli/SKILL.md` lines 38-39, `AGENTS.md` line 52). Every ticket is already in `done` when the milestone verification starts. Line 105 assumes the ticket waits in `in-review` for the blind pass, which is the per-ticket model. Line 108 half-acknowledges this ("or stays `done`"). Contradicts point 4 and the ticket lifecycle in `harness-cli/SKILL.md` lines 24-36.

### B6. "say so and ask" after the handoff

- `AGENTS.md` line 128: "When it is too complex to finish properly, say so and ask - the one thing that stays whole is your account of what works."

This tells the agent to ask the user without routing through `./factory ticket wait`. Complexity found mid-build is a post-handoff moment. Lines 144-147 say such a question "goes through `./factory ticket wait`, and the rest of the goal goes on." Line 83 was updated to route through `ticket wait`; line 128 was not. Contradicts points 2 and 3.

### B7. Work that meets a grill condition, found after the handoff

- `AGENTS.md` lines 150-151: "Run the full interview and plan cycle for work that has no ticket yet and meets one of the conditions above, and write the result as a ticket."

Unconditioned on the handoff. If the build uncovers ticketless work that touches security or data integrity, this sentence sends the agent back into interview and plan review, which waits for the user (`plan-review/SKILL.md` lines 101-104). Lines 144-147 say to record it with `ticket wait` and go on. Weak contradiction of points 2 and 5: it is a second plan stop for the same goal.

### B8. Plan review invites a page "whenever", and its poll waits for the user

- `.claude/skills/plan-review/SKILL.md` line 3: "Use at the end of grilling, as its one approval, and whenever the answer is easier to see than to read."
- `.claude/skills/plan-review/SKILL.md` lines 48-49: "Worth it: a plan before building, options with real trade-offs, architecture or flow, a before-and-after, anything with more than two open decisions."
- `.claude/skills/plan-review/SKILL.md` lines 101-102: "The poll stays silent until the user acts. Leave it running; never kill it. Run it in the foreground unless your harness has a tracked background job that is guaranteed to wake you."

Lines 53-54 forbid "a second plan page after grilling for the same work". But line 3 and lines 48-49 invite a comparison page for "options with real trade-offs" at any time, and step 4 blocks on the poll. A trade-off found after the handoff would open a page and wait. No sentence says the skill is for before the handoff only. Weak contradiction of points 2 and 5.

## C. Ticket lifecycle consistency

Statuses. Consistent across files: `todo -> in-progress -> in-review -> done`, plus `blocked` and `cancelled` off the flow (`AGENTS.md` lines 40-46, `harness-cli/SKILL.md` lines 81-97, `FORMATS.md` line 13 "six folders").

What `in-review` means. Three wordings, not one:

- `AGENTS.md` line 40-41: "`in-review` before you verify." The word "verify" is also the name of pipeline step 3 (line 142) and of the blind-verification skill. Read with those, this sentence says a ticket goes to `in-review` for blind verification, which is the per-ticket model.
- `AGENTS.md` lines 79-80: "A ticket moves to `in-review` only after its checks ran green and the change is committed."
- `harness-cli/SKILL.md` lines 88-90: "`in-review` - built, and you are checking it: its checks, its review, browser QA where it is user facing." This puts the checks inside `in-review`, while `AGENTS.md` line 79 and `harness-cli/SKILL.md` lines 28-30 put them before the move.
- `harness-cli/SKILL.md` lines 30-32 is the clear one: in `in-review` the agent runs "its own checks green, and a review at normal risk (blind verification waits for the milestone end or the push)".

Ordering of checks (before the move, or in `in-review`) is inconsistent between `AGENTS.md` line 79 and `harness-cli/SKILL.md` line 89. The word "verify" in `AGENTS.md` line 40 is ambiguous.

When `./factory report` runs. Consistent: after `ticket move <id> done`, once per ticket (`AGENTS.md` lines 35-38, `harness-cli/SKILL.md` lines 33-34, 47-53, 91). `AGENTS.md` line 59 "Report after, not before" for a milestone is compatible. One loose end: `harness-cli/SKILL.md` line 91 defines `done` as "checked, and reported", while the report runs after the move to `done`, so a ticket sits in `done` unreported for one command. Not a contradiction in practice.

Findings file name. `verify/SKILL.md` lines 46-47 name the findings file `.factory/artifacts/verify-<ticket-id>.md`. The norm is now a milestone or push boundary, and no milestone-scoped name is given.

## D. Things I checked that hold

- `AGENTS.md` lines 61-64, 83, 131-147, 167-170 and `grill/SKILL.md` lines 94-108 state the handoff, the no-stop rule, `ticket wait`, and the boundary rule consistently.
- `plan-review/SKILL.md` lines 53-54 states the one-approval rule.
- `review-gates/SKILL.md` lines 10-17 (agreement paragraph) and 48-50 route post-handoff gates through `ticket wait`.
- `design-mock/SKILL.md` lines 108-110 tell the agent to fill a gap "in your report rather than in a question".
- `browser`, `browser-qa`, `frontend-design`, `security-check`, `simple-english`, `unslop`, `adopt` and the output style contain no instruction to stop for the user after the handoff. `adopt` step 3 asks the user, but adopt runs on an empty board before any goal is set.
- No file gives a different handoff line.

## Verdict

VERDICT: FAIL - (B1) harness-cli/SKILL.md lines 44-45, 69, 103-105: a review gate hands the session back, unconditioned on the handoff, against lines 77-79 of the same file; (B2) review-gates/SKILL.md lines 54-55 "One sentence, then stop", unconditioned; (B3) AGENTS.md lines 164-165 and verify/SKILL.md lines 24-27, 33: per-ticket blind verification for high risk, against AGENTS.md lines 167-168; (B4) verify/SKILL.md line 3 "always before telling the user something is done" is per ticket; (B5) verify/SKILL.md line 105 moves work to `done` after the blind pass, the per-ticket model; (B6) AGENTS.md line 128 "say so and ask" without `ticket wait`; (B7) AGENTS.md lines 150-151 restart the interview and plan cycle post-handoff; (B8) plan-review/SKILL.md lines 3, 48-49, 101-102 invite a waiting page at any time; plus the `in-review` wording drift in AGENTS.md line 40 and harness-cli/SKILL.md line 89.
