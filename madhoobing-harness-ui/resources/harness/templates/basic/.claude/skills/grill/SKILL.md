---
name: grill
description: Use when a request has unresolved product behavior, conflicting requirements, uncertain scope or access, costly design choices, security or data-integrity decisions, or an unplanned UI. Do not reopen a clear approved ticket unless new facts change its scope or authority.
menu: turning a vague requirement into buildable tickets, by research before asking
order: 1
harness: true
---

# Grill

Settle the choices that change the outcome. An approved ticket with clear acceptance criteria is
already a plan. Check it against the current request and access, then build without another
research round, mock offer or approval. This does not waive safety or verification.

## 1. Inspect the known work

Read the request, active ticket, relevant source, tests, README and CI. Read the memory Index,
then use `factory memory show` for relevant decisions; do not read the whole memory file.
Use existing behavior and settled decisions before proposing new choices.

List only unresolved questions that can change scope, acceptance criteria, access, safety or a
costly-to-reverse decision. Include relevant edge cases: empty, large, concurrent, offline,
unauthorized and already-existing inputs. Separate facts from decisions only the user can make.

## 2. Research the unresolved facts

Start with repository evidence and project decisions. For facts not answered there, use current
primary dependency documentation, then other relevant sources. Browse when the user asks for it
or when a current external fact needs verification. Do not research settled choices again.

Check the access needed for the agreed work with read-only checks. Credentials grant access,
not scope. Do not spend credits, deploy or change external state merely to test access.
Do not read or print the user's credential file. Put missing access into the user-question list.

Stop research when each material question has evidence or a specific question for the user.
A new fact earns another pass only if it can change scope, acceptance, access, safety or a costly
decision. Unrelated questions do not extend the loop.

## 3. Ask and agree

Ask remaining decisions in one batch. Give useful options, tradeoffs and a recommendation.
Ask nothing the repository already answers. Asking ends the turn once independent work is done.
For a new visible interface, offer a local mock once through `design-mock`; respect the answer.
Do not repeat an agreed mock or a declined offer.

Write observable Done-when lines. Use end-to-end slices that a person can see or run; the
`harness-cli` skill owns ticket and milestone formats. Record durable user decisions through
`factory memory add` or `supersede`.

Use `plan-review` to show the plan locally and get one approval. Keep pages on this machine.
In unattended cloud mode, write the plan into the ticket, record questions with `ticket wait`,
and follow the approved scope; there is no person present to approve.

When approved, print:

```
Grilling done. Moving to implementing.
```

Move the first ticket to in-progress. After handoff, record an unexpected dependency with
`factory ticket wait` and continue independent work in the goal. Do not request approval again
for unchanged work. A new external target or security decision is not covered by an old approval.

## Pressure checks

- "It is urgent and approved." Start the clear ticket; still reproduce defects, run checks and
  apply the risk-based review rule.
- "The lead said ship, but the tenant boundary is unclear." Settle that boundary before the
  affected action; urgency does not define access or authorize a new target.
- "We already built it." Existing effort does not replace acceptance evidence or permission.
