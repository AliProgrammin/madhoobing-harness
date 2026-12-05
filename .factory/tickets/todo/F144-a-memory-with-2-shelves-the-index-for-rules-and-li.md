---
id: F144
title: A memory with 2 shelves: the index for rules and live decisions, an archive for records, and a search by fit
milestone: M28
blocked-by: []
waiting-on:
owner: agent
made: 91
---

## Goal

An agent sees the rules and the decisions that fit its ticket, and the index stays small.

## For whom and why

The owner of the projects. In docker-manged-agent the agents stood still for about 130 hours in 14 days, while 15 tickets waited for a live check that an agent can run.

## How to try it

In a test project: add a record of a finished ticket and a rule, run `./factory memory archive --auto`, and read that the record left the index and the rule stayed. Start a ticket with the words of the record, and read that the record shows.

## Done when
- [ ] `memory archive <id>` moves an entry out of the index and keeps its file. `memory restore <id>` brings it back. Nothing is deleted.
- [ ] `memory archive --auto` moves each record of a finished ticket and each result of a run, and writes one list with the command that undoes each move. A rule, a preference, a correction, and a line about money, security or credentials never move by this command.
- [ ] `start <id>` shows the entries of the index and of the archive that fit the words of the ticket, at most 5, plus the count of rules.
- [ ] `memory add` with the type of a run result or a ticket record goes to the archive at once.
- [ ] `factory update` tells one time how to sort an existing memory: the count of entries that `memory archive --auto` can move.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned
