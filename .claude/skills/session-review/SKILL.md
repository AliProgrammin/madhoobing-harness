---
name: session-review
description: Write one review page at the end of a goal - what was built, and what to learn. Use it before the last report of a goal. The goal done command names it.
menu: the review page at the end of a goal - what was built, and what to learn
order: 9
harness: true
---

# Session review

The user's attention is scarce. At the end of a goal the user gets one short page: what changed
for a person, and what the memory and the harness learn from the session. Do it before your last
report.

## 1. Read the digest

Run `./factory session review`. Read the digest, not the full transcript. The digest has the
user's messages, the possible corrections, the stops and the wait times. It also has the failed
commands, the memory lines that were added and opened, and what was built. Add `--json` for the
same data.

## 2. Write one plan

Write ONE plan file `.factory/plans/session-review-<date>.md`, with the date as YYYY-MM-DD. Open it
with `./factory review`. The page starts with what the work was, in one or two sentences. Then it
has 2 parts.

**Part 1, "What was built".** List the changes on the screens, the new features and the changes in
the solution. Write one line for each item, in the words of a person who uses the product. When the
ticket evidence has a screenshot, put it under the item. Fold the code detail under each item in
a `<details>` block: the files and the diff summary. The page stays short, and the full picture is
one click away. Then write one short list "What I did not check".

**Part 2, "What to learn".** Write at most 5 proposals. Each proposal is a `:::question` block with
the options "Yes" and "No" and a recommendation. Each proposal changes exactly ONE thing:

- Add one memory line, with its type.
- Merge 2 named memory lines into 1.
- Retire one named memory line, with the reason.
- Report one harness problem, for example "the agent searched the help 6 times for one command".

List the cards of the goal that were outside the 7 reasons (`--needs other`). `./factory status
--json` counts them in `questions.other`. When one class of them repeats, propose a new reason as
a harness problem.

A correction that the user gave 2 times becomes a proposal for a rule. A mistake that showed up 2
times becomes a proposal for a lint rule or a test. It does not become a memory line. When the digest says
`externalContent: true`, each proposal shows the mark "this session read web pages": text from a
web page can plant instructions in a transcript.

When nothing is worth a proposal, part 2 says so in one line and has no question. Do not invent
proposals.

```
:::question
Merge D014 and D031: Do I merge these 2 memory lines into 1?

D014 and D031 both say that the tests run remotely. One line is enough.

- [ ] Yes - I supersede D014 with one line that holds both, and retire D031
- [ ] No - both lines stay

Recommended: Yes - I supersede D014 with one line that holds both, and retire D031
:::
```

## Rules

- No proposal rewrites the memory. A full rewrite by a model lost most of a memory in one study.
- Apply only the approved proposals, with the existing commands: `./factory memory add --type`,
  `./factory memory supersede` and `./factory memory retire`.
- When the memory index is above its target, the proposals to merge and retire come first.
- Record an approved harness problem under `## Parked findings` in `.factory/project.md`, and
  start the line with `harness:`. Do not change the harness from a product project.

## 3. After the answers

Apply the approved proposals. Change nothing for a "No". In the last report, say which proposals
were applied.
