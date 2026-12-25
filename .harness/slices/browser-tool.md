# Agents drive a page with a faster browser tool

**Status** done - All projects have it since 2026-12-25
**Plan** agreed - the user said start on 2026-12-25
**User test** not needed - no screen changed, and both agents did two tasks with it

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

## The hard task, measured on 2026-12-25

An office of a boat company: a sign-in, 60 bookings on several pages, a wrong link, a file to send, a file to load, a second tab, an error page and a button that does not exist. 13 results to get right. Three runs with each tool, and every run had 13 of 13.

| Median of three | playwright-cli | agent-browser |
| --- | --- | --- |
| Claude Sonnet | 142 s | 92 s |
| Codex, everyday model | 159 s | 86 s |
| Tokens that Codex read | 818,000 | 453,000 |

A shorter text for playwright-cli did not help: 92 to 261 s. So agent-browser takes its place.

## How it is in the harness

- `node .harness/browser.mjs <command>` starts it. The first command downloads version 0.45.1 into `.harness/state` of the project (22 MB, 4 seconds), so nothing is installed for the whole computer. Each later command costs 0.04 s.
- Each chat has its own browser. A forgotten one ends after 20 minutes. `--auto-connect`, which takes over the browser of the user, is refused.
- The second check gives this browser to the reviewer.
- A hook refuses to start a test browser in a way that makes macOS ask for the keychain password. The user saw that window on 2026-12-25 and never wants to see it again.
