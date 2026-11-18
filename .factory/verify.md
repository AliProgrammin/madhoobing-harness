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

### A switch says where pages open (F109)
- Get to it: the top bar of the desktop app, between the theme button and the skills button. The source build has it. The installed app does not have it yet.
- Use it: click the switch. The globe icon means the Harness browser. The box with an arrow means your default browser. The tooltip says the same. Check: `node scripts/browser-switch-check.mjs` in `madhoobing-harness-ui`, after `npx electron-vite build`.
- Traps: the address bar of the Browser tab always loads in the app. The web build has no switch. An address that is not http, https or file stays in the app.

### Each report starts with what was finished (C041)
- Get to it: `./factory report "<asked>" "<bullet>"` in a project with harness version 54.
- Use it: the output lists each ticket that reached done since the last report. The reply of the agent starts with `Done:` and one line for each.
- Traps: the first report of a project has no list. The desk of version 52 and 53 is removed.

### Needs you counts only what waits on you (B075)
- Get to it: the Needs you list of the app, in the source build. The installed app does not have it yet.
- Use it: a recorded question shows as a row with its default. A ticket in review shows only in a project with review gates on.
- Traps: a project with an old harness shows no question rows.
