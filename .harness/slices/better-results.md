# The best design skill, a faster browser tool, and results that you are proud of

**Status** done - All 12 projects and app 0.11.0 have the new skills since 2026-12-25
**Plan** agreed - the user said start on 2026-12-25
**User test** not needed - no screen of the app changed. Claude and Codex were tried in a fresh project, and each opened the right skill

**Outcome** Agents in all projects make better screens and finish sooner, and each change is proven before it goes in.

## What won

- **Claude designs with `impeccable`.** The user ranked its page best. In [design-contest](design-contest.md) are the numbers.
- **Codex keeps `frontend-design`.** With Codex it made better pages than the winner: 86.0 against 81.7 of 100, on average of three builds each.
- **Each agent drives a page with `agent-browser`**, about a third faster than before: [browser-tool](browser-tool.md).
- **The rule for great results stays out**, because it cost 13 percent more time for equal results: [proud-result](proud-result.md).

## The answers of the user, 2026-12-25

- Best: B, which is `impeccable`. Second: C, which is `frontend-design`. Both were built by Claude.
- Not for a customer: no skill, `taste-skill`, `ui-ux-pro-max`.
- The winner brings its own program: take its text only, and prove it. "If not proven we might have to take the full thing."

## Decided by the agent, with rules written before the builds

1. The short text was not proven with Claude: 79 and 78 points, against 90, 90 and 87 for the full skill. So the full skill went in.
2. A version with fewer steps was not proven either: 85 and 82, against 92, 88 and 83.
3. Codex keeps the older skill when it is at least 3 points better in three builds. It was 4.3 points better.

## How the winner is in the harness

- All text of the maker stays. Only the start of its program, the places of its files and the page for questions differ. Its live page, its hooks, its account, its paid pictures and the way that starts from a picture of the whole page are out.
- `run.mjs` loads one fixed version of its program into `.harness/state` and checks its fingerprint. Nothing goes in the home folder, and nothing about the project goes out.
- One build with this final version got 91 of 100, against 88, 85 and 78 for the version of the maker in the same judging. That is one build, so it shows "as good", not "better".
- Found in the last try: on a slow network the first command waited without a word until the agent stopped it. `load.mjs` now loads both programs in a process of its own, and the command says after a minute that the agent can go on.
- For a newer version: `project-harness-update` shows it.

## The app

Version 0.11.0 is installed. Its screens are the same as in 0.10.0, and a new project gets the new skills. Checks: 449 tests, eight screen checks with 307 steps, and a project made by the packed app passed its 46 checks. Not done: a look at the window after the install, because the Mac was locked, and the chat check with real agents, because the chat did not change.

The way back: 0.10.0 and 0.9.0 are in `madhoobing-harness-ui/dist/backup`, and 0.8.0 is in `dist/backup-kept`, because the install keeps only two.

The last page that Claude built with the final skill is in `.harness/state/last-design/index.html`. The other test projects are gone.
