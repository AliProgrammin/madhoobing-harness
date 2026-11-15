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
When a user-facing ticket is done, add or correct its entry.

### <feature> (<ticket ids>)
- Get to it: <where a user finds it>
- Use it: <the steps a user takes>
- Traps: <what goes wrong, and what a user sees then>

### The desk: what waits on you, in each project (F108)
- Get to it: the `desk/` folder at the root of a project with harness version 52, or `./factory desk` in that project. The Claude Code status line shows the count.
- Use it: open a file in `desk/`, write your answer after `answer:` and save. Or run `./factory desk <n> "<answer>"`. `ok` takes the default. `drop` removes the question. `desk/00-status.md` says who works now and what is left.
- Traps: an empty answer changes nothing. The agent gets your answer at its next `./factory` command, so an idle agent does not start by itself. A session that started before version 52 has the old skill text until a new session starts.

### Needs you counts only what waits on you (B075)
- Get to it: the Needs you list of the app, in the source build. The installed app does not have it yet.
- Use it: a recorded question shows as a row with its default. A ticket in review shows only in a project with review gates on.
- Traps: a project with an old harness shows no question rows.
