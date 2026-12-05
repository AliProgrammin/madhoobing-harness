---
name: browser-qa
description: Drive the running app headlessly with playwright-cli to see a UI change, reproduce a bug end to end, or capture evidence for a finding, and hand a page to the user. Use when a change is user-facing, when reproducing a reported bug, when a UI needs looking at before it is called done, or when the user should look at a page.
menu: driving the app in a headless browser, and handing a page to the user
order: 6
optional: true
harness: true
---

# Browser QA

Meet the product the way a user does. Code that compiles is not a UI that works.

Runs on `playwright-cli`, which is **headless by default**. Pass `--headed` only when a human is
watching the screen.

This is the tool for each task that needs a browser: to open a page, to sign in, to click through
a flow, to time how long a page loads. It needs no help from the user. Do not use a browser
extension, and never ask the user to connect one. An extension works in the browser of the user
and stops the work until the user acts.

## Setup, once per machine

```
npm install -g @playwright/cli@latest
playwright-cli install --skills
```

`playwright-cli --help` lists every command with its flags. Read it rather than guessing a command.

## 1. Get the app running

Read `.factory/verify.md` first. While its recipe is empty, the facts are in `# Try it yourself`
of `memory.md` (`./factory memory show try`): when you next use them, move them into the recipe. Its recipe has the commands that start the app from zero, the
health check and how to drive it. Its feature map says how a user gets to each feature. A recipe
counts only after one real run from zero. When a step fails, fix the step in the file. When the
file has no recipe yet, start the project's own dev command, then save the commands that worked.

Wait until the URL answers.

When the app or its end-to-end stack already runs for you, use it. Start a new one only when its
setup changed. A full Docker stack can take minutes to start, and a ticket can need 3 runs. When
other agents work on this machine, take a slot with `./factory slot take`. Then use the ports and
names that `.factory/project.md` gives that slot. Put the slot in each container name.

On a ticket, run only the end-to-end specs of the surface you changed. Run the full suite only at
a boundary: a push, a milestone end or a finished feature. When the dev or staging environment
can run it, run it there. On this machine, use the one heavy command in `.factory/project.md`.
It starts the stack, runs the suite and stops the stack. It waits its turn with the heavy checks
of the other projects here. Start it in the background with a timeout. Do the light checks while
it waits.

**Done when:** the target URL returns a page.

## 2. Walk the journey a real user takes

```
playwright-cli open <url>
playwright-cli snapshot
playwright-cli click <ref>
playwright-cli fill <ref> "<value>"
playwright-cli screenshot --filename=.factory/artifacts/<ticket-id>-<step>.png
playwright-cli close
```

`snapshot` prints the page with a ref for each element, for example `e21`. Pass that ref to
`click`, `fill` and the other element commands. Take a new snapshot after the page changes,
because an old ref can point at nothing.

Name every screenshot, trace and log with the ticket or milestone id, under `.factory/artifacts/`
(`F003-reset-form.png`). A file named that way attaches itself to the ticket's `## Evidence`
section on the move to `in-review` or `done`, so the ticket names the proof.

Follow each click path of the surface you changed, not only "the page loads". For each button,
link and form, walk each state it can reach: the first use, a second use, an undo, an error and a
reload. Write down each path that ends in a wrong state, a dead end or a console error.

For a bug, reproduce it end to end **before** touching any code. That reproduction is the only thing
that will later prove your fix is real.

**Done when:** you have a screenshot of every meaningful step, including one showing the failure
when you are chasing a bug.

## 3. Read the screenshots

Open them and look. Be obsessed with pixel perfection: alignment, spacing, overflow, contrast, focus
states, loading states, empty states, narrow widths.

Write down anything that looks off, including things unrelated to your change.

**Done when:** every screenshot has been looked at and every visual problem is written down.

## 4. Put evidence behind every finding

```
playwright-cli tracing-start
playwright-cli tracing-stop
playwright-cli console
playwright-cli requests
```

**Done when:** each finding names a screenshot, a trace, or a console line.

## 5. Record the evidence

Exit code 0 proves the command, not the feature. A `curl` that returns 200 does not see a form
that fails in each browser. For each "Done when" line about something a user sees:

1. Open the named environment, not only the local build.
2. Submit one real form in the browser, for example the sign-in. For an app that this project
   built, create the test account yourself and store it in `.factory/credentials.md`.
3. Take a screenshot or save a log of the result.
4. Record it: `./factory ticket evidence <id> <path> "<what it shows>"`. A file with the ticket
   id in its name links itself on the move.

When such a line has no evidence file, `./factory ticket move <id> done` warns. After 2 failed
fix rounds on the same problem, change the design and say so.

When the user asked for a picture (`proof: screenshot` or `proof: video` in the ticket), the move
to done refuses the ticket until the file is on the disk. For a video:

1. Name the file with the ticket id: `.factory/artifacts/<id>-<what>.webm`.
2. `playwright-cli video-start .factory/artifacts/<id>-<what>.webm`, then do the steps of "How to
   try it", one by one. `playwright-cli video-show-actions` names each action on the page.
3. `playwright-cli video-stop`. Keep the video from 10 to 60 seconds: only the steps, no setup.
4. Record it with the environment that it shows:
   `./factory ticket evidence <id> <path> "<what it shows> - on <environment>"`. A video shows one
   path with the data of that environment. It is not a test.

A screenshot is the same: the last step of "How to try it", one image, named with the id. A ticket
with no screen says so in one line of the ticket: "No screen: <why>".

**Done when:** the ticket lists one evidence file for each line that names an environment.

## 6. Turn what you found into tests

A bug you reproduced by hand should become a test this project runs forever.

**Done when:** you have added the test, or listed the tests worth adding and why.

## 7. Stop what you started

When the ticket ends, stop each server, container and browser you started, by its PID or by
the slot in its name. Leave a stack that other agents use until the last of them is done.

**Done when:** `docker ps` and your process list show nothing that you started and no longer
need.

## Hand a page to the user

A plan, a question or a status is never a page of its own: it is a plan file on the review page
(`./factory review <plan>`), and `./factory review --list` says where it is.

To show the user a page (a review, the running app), write its url where the app that shows this
project looks for it. Name the url in your reply also:

```
mkdir -p .factory/state && echo "<url>" > .factory/state/browser.url
```

With no viewer, the file does nothing and the url in your reply still works. Do not run `open`,
`xdg-open` or `start` unless the user asks for their own browser. Pass a page that a person reads,
not a JSON endpoint or a health check.

To show more than one page in the browser of the user, run one `open` command for each page. A
browser can show only the last file of a command that names several files. Name each page in
your reply, so the user knows how many tabs to look for.

**Done when:** the url is in the file and in your reply.

## The limit of this skill

What you see here is evidence, not a passing grade. A screenshot that looks right does not stand in
for the project's own checks: green comes from running those, per AGENTS.md "Test your work". A
ticket reaches `done` when both are true.
