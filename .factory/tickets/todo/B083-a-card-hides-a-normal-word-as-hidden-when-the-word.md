---
id: B083
title: A card hides a normal word as [hidden] when the word matches a value in the credentials file
milestone: M26
blocked-by: []
waiting-on: Do I narrow the rule that hides credential words on question cards? - default: the rule stays, and agents write around hidden words
owner: agent
waiting-since: 2026-12-08T07:47:42.511Z
needs: limit
options: Narrow it - only values on key: value lines count, never words from prose | Keep it - the rule stays as it is
recommend: Narrow it - real keys stay hidden, and normal words come back on the cards
asked-by: 77e2b5e0-ad42-4abb-9448-6cac6254cb72
tried: Helper agents saw it in 3 projects. I read the code: a value needs only 6 characters, and prose lines count as values.
context: Cards hide each word that matches a value in the credentials file. The rule also takes plain words from the prose of that file, so cards showed [hidden] for words such as account and session.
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
