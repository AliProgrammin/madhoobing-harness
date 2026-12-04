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
- Get to it: the top bar of the desktop app, between the theme button and the skills button. The installed app has it since 2026-11-18.
- Use it: click the switch. The globe icon means the Harness browser. The box with an arrow means your default browser. The tooltip says the same. Check: `node scripts/browser-switch-check.mjs` in `madhoobing-harness-ui`, after `npx electron-vite build`.
- Traps: the address bar of the Browser tab always loads in the app. The web build has no switch. An address that is not http, https or file stays in the app.

### Each report starts with what was finished (C041)
- Get to it: `./factory report "<asked>" "<bullet>"` in a project with harness version 54.
- Use it: the output lists each ticket that reached done since the last report. The reply of the agent starts with `Done:` and one line for each.
- Traps: the first report of a project has no list. The desk of version 52 and 53 is removed.

### Each question card has Yes, No and Not yet, and the answer changes the board (F128)
- Get to it: the question page of a project with the next harness version: `./factory questions --open`.
- Use it: a card for one action has Yes, No and Not yet, each with what occurs. A card with choices has the choices and Not yet. Yes continues the ticket. No cancels a ticket with no work, and `next` tells the agent to finish a started ticket without the step. Not yet parks the ticket: `./factory status` lists it, and `./factory ticket unpark <id>` brings the card back.
- Traps: an agent that asks with no `--yes` and no `--option` is refused. A card from an older version shows its default and Not yet only, with no mark.

### A person who is "not yet" causes no question (F129)
- Get to it: `## People` in `.factory/project.md`, and `./factory people`.
- Use it: `./factory people set "Beyon IT" "the domains" --state not-yet`. A wait that names Beyon IT with `--blocker` parks at once, with no card. Cards with the same blocker share one group card on the question page: Not yet for all, No for all, or one by one.
- Traps: a blocker with the state no refuses the wait. A group answer writes the state of the blocker in `## People`.

### One question page with the waiting plan first, and one chip (F130)
- Get to it: while `./factory review <plan>` waits, run `./factory questions --open`, or press the question chip of the project on the dashboard (source build).
- Use it: the page starts with the text of `## About this project` of `.factory/project.md`, then "Plan to review: <title>" and the plan as it is, then "Questions from the build" and the cards. One send gives the plan answers and the notes on its lines to the waiting `factory review`, and the card answers to their tickets. The chip says "A plan and N questions". `./factory status --json` has `questions.plan`.
- Traps: with no answer and no note on the plan part, no plan review file is written and the plan still waits. A plan in HTML is not on the page. The app keeps the separate plan chip for a project with an older CLI.

### The dashboard shows parked tickets (F131)
- Get to it: the project card on the dashboard (source build), when the user said Not yet to a card.
- Use it: the chip "N parked" opens a list with the title, the question, the blocker and the date of each one. "Open again" runs `ticket unpark <id>` (or `ask --unpark <n>`) through the CLI of the project, and the card reloads.
- Traps: a project with an older CLI has no `parked` list and shows no chip.

### A short ticket, the proof, the 3 lines, Later, and a stopped session (F139)
- Get to it: the dashboard and the Board tab of a project (source build), with a CLI that has the fields of milestone M27.
- Use it: a click on a ticket opens its short form: For whom and why, How to try it, Done when, and Proof. An image shows and a video plays inside the ticket. Commits, hand-off notes and checks fold under "Details". "Ask for a screenshot" and "Ask for a video" run `ticket proof <id> screenshot|video`. The project card starts with 3 lines: finished or not with "N of M lines work", the first address (a click opens it in the app browser), and what is left. "Login expired: <name>" is a chip. The board has a Later column before To do: "Do it now" runs `ticket now <id>`, and a parked ticket has "Open again". "Stopped by an error - N min" is a chip with "Continue", which types `continue` into the agent pane of the project that waits at its prompt. One macOS banner comes for each stop.
- Traps: with an older CLI the ticket reads from its file (the goal shows when "For whom and why" is absent), the card has no 3 lines, and the Later column is empty. Continue refuses when no agent pane waits, or when more than one waits. Screenshots: `madhoobing-harness-ui/.factory/artifacts/F139/`, made with stubbed data.

### The Review tab opens the real question page (B085)
- Get to it: the Review tab of a project, the entry of `.factory/plans/questions.md`.
- Use it: a click on the entry runs `questions --open` and opens the real page in Interrogator, as the chip does. The tab never draws that file. A normal plan with `:::question` cards keeps its answer pickers and shows no fence line.
- Traps: when Interrogator does not start, the tab shows "Open the question page" to try again.

### The app tells the agent that the user sent a page (F140)
- Get to it: any project open in the app, when the CLI writes `.factory/state/answered.json`.
- Use it: 15 seconds after the change, when the project has exactly one agent pane and it waits at its prompt, the app types `The user sent the page "<title>". Read the answers and continue.` and enter, one time for each `at`. When that agent works, it does nothing. In each other case the card shows "Your answers are in - the agent did not continue" with "Tell the agent".
- Traps: herdr gives no session id, so the app does not check that the pane runs the session that the file names. An answer older than 30 minutes does nothing.

### Needs you counts only what waits on you (B075)
- Get to it: the Needs you list of the app, in the source build. The installed app does not have it yet.
- Use it: a recorded question shows as a row with its default. A ticket in review shows only in a project with review gates on.
- Traps: a project with an old harness shows no question rows.
