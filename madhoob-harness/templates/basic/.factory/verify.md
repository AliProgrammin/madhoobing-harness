# Verify

How to start this product and use it as a user, and what each feature does. A checker that never
saw the code reads this file. Write commands, urls and account names. A password goes in
`credentials.md` beside this file.

## Recipe

A recipe counts only after one real run from zero. Save the commands that started and drove the
first working slice, then correct them each time a run fails.

- Start from zero: <the commands that install and start it on a clean checkout>
- Health check: <the command or url that answers when it is up>
- Drive: <how a user uses it: a url and an account, or a command and its input>
- Proof: <what a user sees when it works: the page, the output line, the file>
- Stop and clean up: <the commands that stop it and remove what it made>

## Feature map

One entry for each feature a user sees, from the view of the user. No implementation detail.
When a user-facing ticket is done, add or correct its entry. Name its ticket ids in the heading: when they
are done, the harness tells the user that the feature is ready to try.

### <feature> (<ticket ids>)
- Get to it: <where a user finds it>
- Use it: <the steps a user takes>
- Traps: <what goes wrong, and what a user sees then>
