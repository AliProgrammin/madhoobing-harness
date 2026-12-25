# The best design skill, found with a fair contest

**Status** done - Claude gets `impeccable` and Codex keeps `frontend-design`
**Plan** agreed - the user said start on 2026-12-25
**User test** not needed - the user ranked the pages

**Outcome** The user sees what each design skill makes from the same request, judges it, and the harness gets the winner.

The request: a platform for boat trips, three pages, only the look and feel. Each agent worked alone in a closed box, in a project with one skill or none. Claude Opus 5.6 and Codex `gpt-6.3-astra` built, both at high effort. Two judges, one of each vendor, gave 50 points each and did not know who made what.

## The first round, one build each

| Built by | Skill | Minutes | Cost | Page size | Weak contrast | Small touch targets | Claude as judge | Codex as judge |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Claude | frontend-design | 17 | 3.82 dollars | 778 KB | 2 | 30 | 44 | 47 |
| Claude | impeccable | 19 | 5.28 dollars | 2,469 KB | 4 | 6 | 43 | 47 |
| Claude | ui-ux-pro-max | 16 | 4.27 dollars | 2,066 KB | 0 | 12 | 39 | 42 |
| Claude | taste-skill | 16 | 4.03 dollars | 2,321 KB | 0 | 14 | 35 | 40 |
| Claude | none | 16 | 3.33 dollars | 1,794 KB | 0 | 10 | 38 | 44 |
| Codex | frontend-design | 11 | 24,111 tokens | 1,046 KB | 0 | 16 | 44 | 47 |
| Codex | impeccable | 15 | 29,618 tokens | 2,386 KB | 0 | 19 | 39 | 42 |
| Codex | ui-ux-pro-max | 13 | 30,303 tokens | 2,245 KB | 0 | 0 | 43 | 45 |
| Codex | taste-skill | 12 | 25,151 tokens | 1,307 KB | 0 | 6 | 36 | 40 |
| Codex | none | 13 | 24,736 tokens | 1,177 KB | 4 | 39 | 39 | 45 |

Every page opened in 0.1 to 0.2 seconds, with no error, no missing file and no dead button.

## The later rounds, points of 100

Each line is one judging, so compare numbers only inside a line.

| Built by | impeccable, as its maker gives it | Other version | frontend-design |
| --- | --- | --- | --- |
| Claude | 90, 90, 87 | short text: 79, 78 | - |
| Claude | 92, 88, 83 | fewer steps: 85, 82 | - |
| Claude | 88, 85, 78 | the final one in the harness: 91 | - |
| Codex | 88, 82, 75 | - | 89, 88, 81 |

## What to know

- With Claude, `impeccable` and `frontend-design` were one point apart. The user decided. With Codex, the older skill is better.
- The same page got up to 9 points more or less in another judging, so a small difference between two builds means nothing.
- The text of `impeccable` for Codex is a different one of the same maker. That one was used in the contest.
