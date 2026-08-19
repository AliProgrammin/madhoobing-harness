---
id: B004
title: A plan page still opens in the system browser instead of the app
type: bug
---

# A plan page still opens in the system browser instead of the app

Serving a Lavish plan from an agent in the dock opened the page in the machine's default
browser. The url had to be copied and pasted into the app's browser by hand.

## What is already known

`LAVISH_AXI_NO_OPEN=1` and `HARNESS_UI=1` are both present in that session's environment, so
the suppression the app relies on is reaching the pane. Two things to separate:

- whether `lavish-axi` still launches a browser despite the variable on the path the
  `plan-review` skill uses
- that nothing hands the url over even when it does not launch. The `browser` skill writes
  `.factory/state/browser.url` and the app picks it up; `plan-review` serves the page and
  says the url in prose. So the page appears in the dashboard's session list, and nowhere
  the user is actually looking.

The second is probably the real fix: serving a review page should hand it over the same way
the `browser` skill does, since the whole point is that the user looks at it now.

## Done when

- Serving a plan from an agent in the dock opens it in the app's Browser panel, with the
  address bar holding that url
- No browser window opens outside the app
- A check covers it, driving a real `lavish-axi` session from the dock
