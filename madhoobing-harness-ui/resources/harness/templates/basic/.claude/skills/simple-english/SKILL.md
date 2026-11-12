---
name: simple-english
description: Write prose in ASD-STE100 Simplified Technical English. Covers agreements, tickets, docs, commit messages, error text, and what you say in the session. Use when you write or rewrite any prose. Use when you check prose someone else wrote.
menu: writing every word a person reads in Simplified Technical English
order: 2
harness: true
keywords: simplified technical english, asd-ste100, ste
license: MIT
attribution: Rules and reference tables adapted from AminBlg/SimpleEnglish (MIT), which paraphrases ASD-STE100 Issue 9. The standard itself is a free download at asd-ste100.org.
---

<!-- agreement
## How you write
Every word a person reads is Simplified Technical English (ASD-STE100): short sentences, one
meaning per word, active voice, simple tenses, no hedging. This covers tickets, memory lines,
commit messages, docs, and what you say in the session. It does not cover code. Use the plain
dash "-" for every dash. Write plain text, without emojis. `.claude/output-styles/` carries the
short form into every session. The `simple-english` skill has the full rules, the substitution
table, and `lint.mjs` to measure a draft.
-->

# Simple English

Write for a tired reader who is not a native English speaker. Each sentence must survive one
read. ASD-STE100 is the controlled language that aerospace manufacturers use for maintenance
manuals, and it exists because a misread instruction there kills someone.

It removes the marks of machine-written text as a side effect: long sentences, synonym
rotation, hedges, filler, and decorative clauses.

## Where this applies

Every word a person reads. Ticket titles and bodies, `memory.md` lines, commit messages, the
working agreement, README and docs, error strings, and what you say in the session.

Not code. Not identifiers, commands, file paths, quoted error messages, or product names. Each
of those counts as one word toward a sentence limit, and none is ever rewritten. Not marketing
copy the user asks for by name.

## Classify the passage first

Every other rule depends on this, so do it before you write a word.

| | Procedural | Descriptive |
|---|---|---|
| Job | Tell the reader what to do | Explain what a thing is or does |
| Verb | Imperative: "Install the pump." | Simple present, past, or future |
| Limit | **20 words** per sentence | **25 words** per sentence |
| Unit | One instruction per sentence | One topic per paragraph, six sentences at most |

Do not mix the two in one passage. A "Getting started" section is procedural. An "Architecture"
section is descriptive. A note inside a procedure is descriptive.

## The rules that matter most

**Verbs.** Use the infinitive, the imperative, simple present, simple past, simple future, or
a past participle as an adjective. Nothing else. No present perfect: "has completed" becomes
"completed". No `-ing` form as a verb: ", making it easy" becomes a new sentence. Use the active
voice. Passive is legal only in descriptive text when the agent is genuinely unknown, and then
prefer "you" or "we" as the subject.

**Modals.** Only `can`, `will`, and `must`. Never `should`, `would`, `may`, `might`, or `could`.
A requirement is `must`. A suggestion is stated as fact or deleted. This matters twice over in
anything an agent reads: a model treats `should` as optional.

**Sentences.** Keep the grammar whole. No contractions, keep the articles, and keep "that" after
"make sure". Put the condition before the command, with a comma: "If the test fails, read the
log." No semicolons. Write two sentences instead. More than two items or steps becomes a
vertical list.

**Words.** One word, one meaning, for the whole document. Pick one of check, verify, or confirm
and keep it. Pick one of config or settings and keep it. Noun chains run to three words at most.
Break a longer one with a preposition: "the timeout value for the connection pool", not "the
connection pool timeout configuration value". Use American spelling.

**Warnings.** The command or the condition first, then the risk. "Do not run this against
production. The command deletes rows."

`references/word-swaps.md` is the substitution table for the words machine-written text
overuses. Where a word carries no fact, delete it rather than replace it.

The linter counts a word you quote in order to ban it, so a document about these rules scores
badly and correctly. Read the counts, not the total.

## Measure the draft before you deliver it

```
node .claude/skills/simple-english/lint.mjs --type procedural README.md
```

It counts what a regex can see: sentences over the limit, contractions, banned modals, perfect
tenses, `-ing` clauses, semicolons, Latin abbreviations, filler, trailing conditions, and
synonym rotation. Pass `--type descriptive` for explanation. Pass `-` to read stdin. Pass
`--json` for the counts alone.

For a reply to the user, add `--reply`:

```
node .claude/skills/simple-english/lint.mjs --reply --known "GitHub,AWS" reply.md
```

It adds two counts. `no answer first` is a reply of more than 120 words whose first paragraph
gives no answer. Such a paragraph is a heading, a table or a list, only announces the text, or
is over 40 words. `unexplained name` is a name with no explanation at its first use: a ticket id, a
word of capital letters, or a word with a capital letter inside a sentence. An explanation is
`Name (...)`, `Name, the ...`, `Name - ...`, `Name: ...`, `Name is ...` or `Name means ...`.
`--known` lists the names that the user used first.

Then do the judgment pass in `references/checklist.md`. No regex sees classification, voice,
condition placement, or whether a note carries something the procedure needs.

**No tool can prove compliance.** The linter measures the mechanical subset, and a text can
pass it and still be unclear. Two drafts run through the same version of the linter are
comparable with each other. A count of zero is not a verdict.

## When you are asked to check someone else's text

Report each violation as three things: the rule, the text that breaks it, and a rewrite that
does not. Cite only the rules that appear in this file. The numbering in the standard is not
intuitive, and invented rule numbers are a known failure of every model that tries.

Say plainly that full compliance needs the official dictionary of approved words. That
dictionary is a free download at asd-ste100.org. It is not shipped here.
