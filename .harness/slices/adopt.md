# An old project or folder moves into the harness, with its notes in order

**Status** done - 2026-12-25, a step of the plan in project-list
**Plan** agreed - the user said start on 2026-12-25
**User test** passed on 2026-12-25 - Codex (gpt-6.1-terra), 1 of the 8 journeys of project-list. The yes on the page came from outside the tester, nothing else is open

**Outcome** The user picks an old folder. After one page with before and after, its rules, decisions and open work are in the places of the harness, and no file is lost.

## How it works

- The skill `adopt` is part of the harness, so it also works in a clone with no app. Any agent can follow it.
- In the app, "Use a folder that I have" has one more choice: "Put my old notes in order". It is not ticked. It opens a chat that follows the skill.
- The agent reads and changes nothing. Then one page shows before and after, what is no longer true, and the points that only the user can judge.
- After the yes, rules go to `AGENTS.md`, decisions to `docs/MEMORY.md`, what the product does to `docs/PRODUCT.md`, open work to slices and passwords to `.harness/local/credentials.md`. Links and paths are corrected, and the tests run before and after.
- Every old file stays in `.harness/state/install-backup/`. The user deletes it, never the skill.
- A project with the old harness takes the same way, so the installer has no second set of steps.

## Acceptance examples

| Action | Expected | Observed on 2026-12-25, with real agents on made-up projects |
| --- | --- | --- |
| Adopt a project with `.planning/` | Its open work is in slices, and its tests pass as before | True. A wrong tax rule in the notes was corrected, and a price list that a script reads stayed in its place |
| Adopt a folder with documents only, with Codex | The files stay, and the rules and decisions have a place | True. The newest plan counts, and the customer list stayed out of Git |
| Adopt a project with the old harness | Its old task folder is gone, and nothing breaks | True. It found data that a script needs in the old folder and put it back |
| Say no on the page | Nothing in the folder changed | True, each file is the same |
| Adopt a folder with a password in a note | It is in `credentials.md`, and Git does not see it | True |
| Tick the choice in the app | A chat starts, and the plan waits under "Needs you" | True |
| Install from GitHub into a made-up project with its own rules, hooks and a skill, then say "Adopt this project" (2026-12-28) | A plan, and after "Start" everything has its place | True with Claude Sonnet and without Interrogator: the plan and 4 questions came in the chat. Its tests passed before and after |

On 2026-12-28 one fault was found and repaired: after the skill of the project moved, its empty `.claude/skills` folder stayed, and Claude Code did not list the skills of the harness. `setup.mjs` now makes the link in its place, and a test holds it.

Nothing moved before the page in any of them. `test/lean.test.ts`, `scripts/tour-check.mjs` and step 11 of `scripts/t3-chat-check.mjs` hold the part in the app, and the tests of the harness hold the installer.

## Next

Nothing. The other old folders move only when the user presses the button.
