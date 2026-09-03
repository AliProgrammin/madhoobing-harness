---
name: browser-qa
description: Drive the running app headlessly with playwright-cli to see a UI change, reproduce a bug end to end, or capture evidence for a finding. Use when a change is user-facing, when reproducing a reported bug, or when a UI needs looking at before it is called done.
menu: seeing a UI change headlessly before you call it done
order: 6
harness: true
---

# Browser QA

Meet the product the way a user does. Code that compiles is not a UI that works.

Runs on `playwright-cli`, which is **headless by default**. Pass `--headed` only when a human is
watching the screen.

## Setup, once per machine

```
npm install -g @playwright/cli@latest
playwright-cli install --skills
```

`playwright-cli --help` lists every command with its flags. Read it rather than guessing a command.

## 1. Get the app running

Start the project's own dev command and wait until the URL answers.

**Done when:** the target URL returns a page.

## 2. Walk the journey a real user takes

```
playwright-cli goto <url>
playwright-cli click "<visible text>"
playwright-cli fill "<field>" "<value>"
playwright-cli screenshot .factory/artifacts/<ticket-id>-<step>.png
```

Name every screenshot, trace and log with the ticket or milestone id, under `.factory/artifacts/`
(`F003-reset-form.png`). A file named that way attaches itself to the ticket's `## Evidence`
section on the move to `in-review` or `done`, so the ticket names the proof.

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
playwright-cli console
playwright-cli requests
```

**Done when:** each finding names a screenshot, a trace, or a console line.

## 5. Turn what you found into tests

A bug you reproduced by hand should become a test this project runs forever.

**Done when:** you have added the test, or listed the tests worth adding and why.

## The limit of this skill

What you see here is evidence, not a passing grade. A screenshot that looks right does not stand in
for the project's own checks: green comes from running those, per AGENTS.md "Test your work". A
ticket reaches `done` when both are true.
