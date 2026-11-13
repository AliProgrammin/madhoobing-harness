---
name: browser
description: Put a page in front of the user - a review session, the running app, a report - by handing the url to whatever is showing this project rather than launching a browser yourself. Use when a tool prints a url, when opening a Plannotator review, when showing the app you just built, or any time the user should look at something.
menu: putting a page in front of the user instead of printing its url
order: 7
harness: true
---

# Browser

A url you print is a url the user has to go and fetch. **Hand it over** instead: write it
down where the thing showing this project is watching, and the page arrives in front of
them.

```
mkdir -p .factory/state && echo "<url>" > .factory/state/browser.url
```

That is the whole mechanism. A viewer opens the page and clears the file; with nothing
watching, the file sits there harmlessly and the url you printed still works. So this is
safe to do every time, and there is no environment to check first.

## Do it whenever a url is worth looking at

- A **Plannotator** review you just opened. The `plan-review` command does this for you.
- The **app you are building**, once it serves something.
- A report, a coverage page, a rendered diagram, a preview build.

Pass the url that a person should look at. A JSON endpoint or a health check belongs in
your report as text, because a page nobody would read is noise on their screen.

**Done when:** the url is in the file and named in your reply, so it works whether or not
anything is watching.

## Launching a browser yourself

Reserve `open`, `xdg-open` and `start` for the moment the user asks for their own browser
by name. Those commands reach past whatever is showing this project and land the page
somewhere else, which is how a review session ends up in a window nobody is looking at.

Where the tool insists on launching one, tell it to stop:

```
plannotator annotate <file> --browser none   # and it prints the url to hand over
```

**Done when:** the page opened where the user is already looking.

## When you need to drive the page

Reading the page, clicking through it, checking its console: that is the `browser-qa`
skill and playwright-cli. This skill only shows a page to a person.

## The bar

The user reads your reply and the page is already open. They click nothing, and paste
nothing into an address bar.
