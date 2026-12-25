# Agents drive a page with a faster browser tool

**Status** working - a step of the plan in better-results
**Plan** agreed - the user said start on 2026-12-25

**Outcome** An agent that tries a page finishes sooner, and the checks stay as good as today.

## Measured on 2026-12-25

The same small shop page, the same task: two items in the cart, a form, an order, a picture. Claude Sonnet did it three times with each tool.

| | playwright-cli 0.1.26 (now) | agent-browser 0.45.1 |
| --- | --- | --- |
| Right answer | 3 of 3 | 3 of 3 |
| Time of the agent, median | 34 s | 20 s |
| Cost, median | 0.21 dollars | 0.21 dollars |
| Time in the tool alone | 3.4 s | 1.0 s |

## What to know

- It has the license Apache-2.0 and comes from Vercel. It can also drive Electron apps, so it could look at the Harness app.
- Its version is below 1 and changes each week, so the harness must name one version.
- Its default session is one browser for all agents of the computer. Each agent must name its own session, or one agent takes the page of another.
- The tests of the app use the Playwright library and stay. Only the skill of the agents changes.
- Its skill sets itself above each other browser tool and asks for an install for the whole computer. The harness needs its own short text in place of it.

## Next

Not measured: a long task with many pages, a page behind a sign-in, and Codex. Try these with both tools before the switch.
