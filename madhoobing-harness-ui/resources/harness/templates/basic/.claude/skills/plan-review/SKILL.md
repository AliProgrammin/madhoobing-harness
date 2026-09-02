---
name: plan-review
description: Show a plan, comparison, or diagram as a reviewable Lavish page so the user can see it and annotate it before you build. Use at the end of grilling, as its one approval, and before the handoff whenever the answer is easier to see than to read. After the handoff, the user is not there to read a page.
menu: showing the plan as a page the user can annotate, before you build
order: 2
harness: true
---

# Plan review

Before you build, the user sees the plan and marks it up. Prose in a terminal is a bad review
surface: a plan with a diagram, a comparison, and the open decisions laid out is a good one.

This is for planning and discussion. A UI design goes to the `design-mock` skill instead, where the
user meets the product standing on its own rather than framed inside a review tool.

Runs on `lavish-axi`. No install needed: `npx -y lavish-axi <command>`.

Lavish is the surface. It serves from this machine, so the page carries the user's annotations back
to you and the project keeps it. Publishing the same html to claude.ai as an Artifact loses the
annotations, and sends the plan to a third party - so it is not a substitute here, and neither is
any other host.

## One session at a time

**Never serve a second Lavish session while one is open.** Two live review surfaces means one of
them gets forgotten, and forgotten feedback is worse than no feedback.

Write as many artifacts as the work needs. Serve one at a time.

Before opening anything new, end what is open:

```
npx -y lavish-axi end <the-open-file>.html
```

The review is over when the user has answered, not when you have finished editing. End it then, and
say in the conversation that you have. Ending it as the agent still allows a plain reopen later, so
there is no reason to leave one running.

There is no command that lists open sessions, so this is discipline: track the one you opened, and
close it before you open the next.

**Done when:** at most one Lavish session is being served at any moment.

## 1. Decide it is worth a page

Worth it, before the handoff: a plan before building, options with real trade-offs, architecture
or flow, a before-and-after, anything with more than two open decisions. After the handoff a page
waits on nobody: record the decision it needs with `./factory ticket wait` and go on.

Not worth it: a one-line answer, a yes or no question, a single command.

One stop, not two. When the `grill` skill ends with this page and the user's go, that is the one
approval. Do not show a second plan page after grilling for the same work.

**Done when:** you can say what question the page answers.

## 2. Read the playbooks first

```
npx -y lavish-axi design
npx -y lavish-axi playbook plan
npx -y lavish-axi playbook diagram      # flows, architecture, state
npx -y lavish-axi playbook comparison   # options and trade-offs
npx -y lavish-axi playbook code         # source, diffs, file contents
```

One page usually combines several. Open every playbook that matches before writing any HTML.

**Done when:** you have opened each matching playbook.

## 3. Write the page

Put the decision at the top, the evidence under it, and the open questions at the end with a
recommendation on each.

Use Mermaid for flows and architecture rather than hand-built boxes: the user can edit a rendered
Mermaid diagram directly as a whiteboard and send the changes back.

Show, do not describe. If the page is about existing UI, screenshot it and embed it.

**Done when:** someone who was not in the conversation could act on the page.

## 4. Open it, hand it over, and wait

```
npx -y lavish-axi .factory/plans/plan.html --no-open
mkdir -p .factory/state && echo "<the url it printed>" > .factory/state/browser.url
npx -y lavish-axi poll .factory/plans/plan.html --agent-reply "<what you built, what to look at first>"
```

Serving prints a url; a printed url is one the user has to go and fetch. Writing it to
`.factory/state/browser.url` puts the page in front of whatever is showing this project,
which opens it and clears the file. With nothing watching, the file sits there harmlessly
and the printed url still works, so do this every time. That is the `browser` skill's
mechanism - see it for what else is worth handing over.

`--no-open` keeps the tool from reaching past that viewer into a system browser. Do the
same on every reopen.

The poll stays silent until the user acts. Leave it running; never kill it. Run it in the
foreground unless your harness has a tracked background job that is guaranteed to wake you.

**Done when:** the url is in the file and the poll has returned the user's feedback.

## 5. Apply, reply, repeat

Apply every queued prompt, then poll again with `--agent-reply` describing what changed. The page
live-reloads, so the user sees edits as you make them.

**Done when:** the user has no more feedback.

## 6. End it, then build

```
npx -y lavish-axi end .factory/plans/plan.html
```

Build from the tickets. The `grill` skill wrote them before the page; if none exist yet, write
them now. The page was the conversation; the tickets are the record.

**Done when:** the session is ended and the tickets are written.
