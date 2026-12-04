---
id: B083
title: A card hides a normal word as [hidden] when the word matches a value in the credentials file
milestone: M26
blocked-by: []
waiting-on: Do I change the rule that hides credential values on a card? - default: the rule stays, and agents word around a hidden word
owner: agent
waiting-since: 2026-12-04T17:31:39.158Z
needs: limit
options: Hide only values that look like a secret - a word from a prose line counts only with a digit or a symbol, or with 12 or more characters. A short plain password in a prose line can then show on a card | Leave the rule - agents word around a hidden word, and some cards stay harder to read
recommend: Hide only values that look like a secret
asked-by: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
tried: 2 helper agents saw it in 3 projects. I read the code: a value needs only 6 characters.
context: The harness hides each word on a question card that matches a value in the credentials file of the project. It also takes normal words from prose lines of that file. So some cards showed [hidden] for words such as account, session and a company name. The rule is a security guard, so no agent changes it alone.
---

## Goal

One sentence on what has to become true.

## Done when

- [ ] Something you can observe being true or false
- [ ] Another one

## Steps

- [ ] Reproduce it as a user, end to end
- [ ] Find the cause
- [ ] Make the smallest fix
- [ ] Add a test that failed before the fix
- [ ] Use it as a user again
- [ ] Revert what a wrong guess added
