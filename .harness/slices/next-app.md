# The app 0.8.1 brings the harness that cleans up and keeps a review page open

**Status** done - The harness is in 12 projects, and the app 0.8.1 is built. Its install waits for a word of the user.

**Plan** agreed - the user said start on 2026-12-25, on the report page. The user wants agents that start in a project to "understand and remove dead code, or at least in the plan say something about it"

**Outcome** Ali starts an agent in a project. The plan names what is left over there and what goes. A review page stays open when its chat or the app ends.

## Acceptance examples

| Action | Expected | Observed |
| --- | --- | --- |
| Ask for a feature in a project with dead code | The plan has a clean-up step | True in a real try: step 5 removes an old file "because nothing uses it" |
| End the chat that opened a review page | The page stays, and the next agent hears of the answers | True in the test of the harness |
| Update the harness in each project | Own files, rules and skills stay | True in 12 projects, 39 of 39 tests in each |
| End the app while a page is open | The page stays | True in `ask-check` |

Checked on 2026-12-25: types, lint, 419 unit tests, the eight screen checks (292 steps) and the 7 start checks of the packed app.

**User test** passed on 2026-12-25 - Claude Code planned a feature in a small shop with dead code

## Next

Install 0.8.1 from `dist` after a word of the user, and not while a review page of the app 0.8.0 is open. That app takes its pages with it when it stops.
