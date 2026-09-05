# F027 routing proof - 2026-09-05

Three real tickets filed in AIPICK at 04:22 UTC, routed by `claude -p` on the runner with two
codebases configured (todo, orbit).

| Ticket | Title | Router answer | Result |
| --- | --- | --- | --- |
| AIPICK-1 | Todo: completed items sink to the bottom of the list | todo, confident: "The ticket explicitly concerns the plain todo app's list ordering behavior for completed items" | Routed to todo, label `codebase:todo`, brief typed into session `todo` |
| AIPICK-2 | Orbit: show the app version under the sign-in form | orbit, confident: "The ticket explicitly names the Orbit login page and sign-in form, which belong to the Orbit Next.js app" | Routed to orbit, label `codebase:orbit`, brief typed into session `orbit` |
| AIPICK-3 | Friendlier error messages | unsure: "Improving user-facing error message wording is generic and could apply to either the todo app or Orbit, with no details tying it to one" | Asked on the ticket, label `waiting-on-requester`, nothing typed |

Bridge log lines:

```
04:22:54 route-asked AIPICK-3
04:22:57 pickup AIPICK-2 codebase orbit session orbit
04:23:00 pickup AIPICK-1 codebase todo session todo
```

Open until the Factory token is in place: the person-answer on AIPICK-3. The bridge still runs
as Admin, so a reply by Admin reads as its own comment. See F026's wait.
