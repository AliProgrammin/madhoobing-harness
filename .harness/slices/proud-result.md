# An agent makes a result that the user is proud to show

**Status** done - Tested in 14 pairs. The new rule does not make better results, so it stays out
**Plan** agreed - the user said start on 2026-12-25
**User test** not needed - nothing changed that a person can see

**Outcome** The work of an agent fits the whole product, is complete for a person who sees it for the first time, and its few tests matter.

## Known

- The rules have the steps: understand, plan, build, check. They do not have the ambition, and "Build the minimum" can be read as "do little and stop".
- "Make it amazing" alone changes little, because each agent thinks that it does that. A bar that it can check works better.

## The text that the user saw

> **Make the result something the user is proud to show.** The plan decides how much you build. Inside it, finish the thing. "Minimum" is about code, never about the result.
>
> - **It fits the whole.** Before you build, look at how the product does the nearest thing. Use the same words, places and behavior. If the new part makes an old one strange or double, solve that in the plan.
> - **It is complete.** A person who sees it for the first time reaches the result without help, also with no data, while it loads and when it fails.
> - **Its tests matter.** Write the test that fails when the user would be hurt. One of those is worth more than ten that repeat the code.

"Build the minimum" becomes "Write the minimum code", so that the two rules agree.

## Measured on 2026-12-25

One small studio app with bookings, three tasks in the words of a normal user ("start at once, I am away"), Claude and Codex as builders. A judge of the other vendor used both results without the names, with a list of what a guest and the studio need, and planted three faults to see if the tests find them.

| Rules | Pairs | Right lines | Planted faults found | Time | The judge prefers |
| --- | --- | --- | --- | --- | --- |
| Today | 8 | 77 of 92 | 21 of 24 | 3,018 s | 4 times |
| With the text above | 8 | 74 of 92 | 22 of 24 | 3,418 s, 13 percent more | 4 times |

A shorter rule asked for an act in place of a wish: "Before you say that a change is done, use it one time as the person who needs it: on a phone, with nothing in the list, with full and with old data, and with the server stopped."

That one did not win either. In 6 pairs it got 54 of 72 lines right, and the rules of today 57. The planted faults were 13 against 12 of 18, the time was 3 percent longer, and the judges were split 3 to 3.

**Why it does not help:** the builders already do this today. Each one opened a browser and tried odd data, a phone and a stopped server, with the old rules too. What they miss, they miss with each text: a line for an empty list, a class that is over, an answer of the server that is not JSON. A second pair of eyes found these each time. The harness has that already: one tester that did not build it, when the features of a plan are done.

**Decision:** no new rule. "Build the minimum" stays too, because nothing shows that it makes a result worse.

## Next

Nothing. Open it again when a model or a rule changes, with a test like this one.
