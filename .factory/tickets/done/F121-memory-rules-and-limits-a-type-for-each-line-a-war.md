---
id: F121
title: Memory rules and limits: a type for each line, a warning on a similar line, a last-used date
milestone: M24
blocked-by: []
waiting-on:
owner: agent
session: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
---

## Goal

The memory of a project stays short and true, and each line says what kind of fact it is.

## Done when

- [ ] `factory memory add` takes a type: correction, preference, decision, rule or pointer. The index shows it.
- [ ] `memory add` warns when a line with a similar title exists and names its id. It still writes.
- [ ] `memory show` records the date of use. `memory list` marks a line that no session opened for 30 days.
- [ ] A line can carry a "check again on" date. `memory list` marks a line that is past its date.
- [ ] The agreement or the harness-cli skill has the save list and the do-not-save list: no release notes, nothing that git records, no single cases.
- [ ] The limit warning names the lines that are candidates to leave. No command removes a line without the user or a `memory retire`.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned

## Checks

- 2026-12-02 green: cd madhoob-harness && nice npm test (exit 0, verify-v74)

## Commits

- 0f27db1 F121: memory lines get a type, a check date, a date of use and a warning on a similar title
