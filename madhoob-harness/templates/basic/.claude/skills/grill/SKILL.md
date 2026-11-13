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
research round, mock or approval. This does not waive safety or verification.

## 1. Inspect the known work

Read the request, active ticket, relevant source, tests, README and CI. When the project has a
brief, read it with `./factory brief`. Read the memory Index,
then use `factory memory show` for relevant decisions; do not read the whole memory file.
Use existing behavior and settled decisions before proposing new choices.

List only unresolved questions that can change scope, acceptance criteria, access, safety or a
costly-to-reverse decision. Include relevant edge cases: empty, large, concurrent, offline,
unauthorized and already-existing inputs. Separate facts from decisions only the user can make.

## 2. Research the unresolved facts

Start with repository evidence and project decisions. For facts not answered there, use current
primary dependency documentation, then other relevant sources. Browse when the user asks for it
or when a current external fact needs verification. Do not research settled choices again.

Before you plan a new part, look for one that exists: a tool, a library, or code in this
repository. Name what you found in the plan, and why you use it or not. New code is the last
choice.

Collect all access before the handoff, because the user is gone after it. List each account
step, credential and dev test login the work needs. Check each one with read-only checks.
Credentials grant access, not scope. Do not spend credits, deploy or change external state merely
to test access. Check that each access can renew itself: find how long a token or session lives
and how it refreshes. Write each login into the `## Access` list of `.factory/project.md`: its
state, its expiry and how it renews. Show that list to the user before the handoff line. Put
missing access, and access that cannot renew without the user, into the user-question list. Try
your own tools before a step goes into that list, and say what you tried. For an app that this
project built, the test account is your work: create it, store it in `.factory/credentials.md`
and sign in headless. Ask the user only for the user's own accounts. When the user pastes a secret and tells you to keep it, write it to
`.factory/credentials.md`. Never print it.

Stop research when each material question has evidence or a specific question for the user.
A new fact earns another pass only if it can change scope, acceptance, access, safety or a costly
decision. Unrelated questions do not extend the loop.

## 3. Ask and agree

Start the clear part of the request at once. Ask remaining decisions in one batch. Give the
smallest useful option first, then larger ones, with tradeoffs. Recommend the smallest option.
Recommend a larger one only when a named line of the brief needs it, and name that line. Ask nothing the repository already answers. Order, priority
and reversible choices are not questions: take a default and record it with `factory memory add`.
Asking ends the turn once independent work is done. AGENTS.md "Questions and defaults" has the
full rule.
For a new visible interface, build the local mock at once through `design-mock`. Do not ask
first: a mock is local and easy to undo. Open it, then ask the questions with the mock in front
of the user. Skip it only when the user says no mock. Do not build an agreed mock again.

For a new product or a new goal, write the request into the brief before the first ticket:
`./factory brief set` with the user's words, one need for each line. Give each ticket
`--serves` with the brief lines it serves. A ticket outside the brief goes to the user in one batch,
with the other questions. `./factory brief outside` lists those tickets. `outside` always means not yet
agreed. The user's yes makes the brief grow: `./factory brief add` with the user's words, then
`./factory ticket serves` to point the ticket at the new line.

Give each new ticket its `touches:` line: the folders and files it changes, from the project
root. Use `./factory ticket new "<title>" --touches src/api/,docs/setup.md`. Then `next` can say
which tickets run side by side.

Write observable Done-when lines. Use end-to-end slices that a person can see or run; the
`harness-cli` skill owns ticket and milestone formats. For a new goal with nothing runnable, the
first ticket is the smallest end-to-end slice: one path a user can run, before any platform,
pipeline or second service. A slice that runs shows a wrong direction in hours, not days. The
milestone file has a line `Runs end to end:` for its command or url. While that line is empty,
`next` asks for the slice. Record durable user decisions through
`factory memory add` or `supersede`.

Some goals have no end in a test, for example "until it feels like Skate" or "2x faster". Such a
goal needs a target before the handoff. Agree these values with the user, and write them into the `target:` block of
the milestone (`factory help target`):

- the score command: a test run, a benchmark, or the `judge` skill with a rubric (turn it on
  with `./factory skills enable judge`);
- the threshold and the direction;
- the reference, for example Skate 1 and not Skate 3, and the images the judges compare;
- the tools and the access: GPU, Blender, a browser;
- the plateau limit (default 5 runs) and a run cap.

Use `plan-review` to show the plan in one Plannotator review and get one approval. Keep pages
on this machine. While the plan waits for the approval, record it with
`./factory ask "<question>" --tried "<what you tried>" --blocks-goal`. Then the stop hook lets the
session stop and tells the user.
In unattended cloud mode, write the plan into the ticket, record questions with `ticket wait`,
and follow the approved scope; there is no person present to approve.

When approved, print:

```
Grilling done. Moving to implementing.
```

Move the first ticket to in-progress. After handoff, follow "Questions and defaults": a wait only
for a ticket that cannot pass without the answer, with your default named in it. Do not request
approval again for unchanged work. A new external target or security decision is not covered by
an old approval.

## Pressure checks

- "It is urgent and approved." Start the clear ticket; still reproduce defects, run checks and
  apply the risk-based review rule.
- "The lead said ship, but the tenant boundary is unclear." Settle that boundary before the
  affected action; urgency does not define access or authorize a new target.
- "We already built it." Existing effort does not replace acceptance evidence or permission.
