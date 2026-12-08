---
name: wireframe-rounds
description: Design a new app or screen in short rounds of gray wireframes. Lock the frame, then one decision per round, then show the real high-fidelity mocks. Use before any full mock, for a new app, a new screen or a redesign.
menu: gray wireframes in rounds, one decision each, before the real mocks
order: 3
harness: true
---

# Wireframe rounds

A full mock asks "do you like the look?" before "is this the right shape?". The user cannot answer
the first question while the second is open. So lock the shape first, in cheap gray wireframes, one
decision at a time. When the shape is locked, make the real mocks.

Evidence: in one session, 3 full mocks from one detailed brief took 54 minutes. The user rejected
all 3 as "too much and too alike". Then 4 gray rounds locked the same app in 18 minutes.

## Round 0 - Pain points, not features

1. Write the user's pain points in the user's words. Take them from the request, the memory and the
   earlier plans.
2. Ask one time: "Which app that you use is closest to what you want?" Ask for a screenshot.
3. Do not copy the feature list of an older plan into the first wireframe. A feature from an older
   plan gets the question "Do you need this at all?" before it gets a box.

## Round 1 - The frame

1. Make one HTML file of gray boxes, under 20 KB. Use the system font and one mark color only.
2. Show the main regions. Run one user story through them, in steps (keys 1 to N).
3. Ask 2 questions at most: "Is the frame right?" and the biggest open choice.

## Rounds 2 to N - One decision in each round

1. Keep the locked parts. Change only the part of this round.
2. When the decision has choices, put 2 or 3 options in one file (keys A, B, C).
3. Give each question your recommendation and its reason.
4. The user's note overrides the option that the user picked. A "Yes" with a note that removes a
   part removes the part.

## Each round

1. Take a screenshot of each step. Look at each one, and fix what is wrong before the user sees it.
2. Put the live HTML in the plan with a picture line, for example
   `![Frame](../artifacts/design/<app>/round-1/index.html)`. The review page shows it in place, and
   the user clicks through it there. Do not send the user to Terminal to open it.
3. Open the plan with `./factory review`, as a tracked background job.
4. Save each lock with `./factory memory add`. Supersede the older decision that it replaces. Update
   or cancel each ticket that the lock changes.

## Last round - The real mocks

When every region is locked, start this round.

1. Give each maker agent the pain points, the locked wireframes and the reference app. Do not give
   a long feature spec: one detailed brief makes the makers give the same answer.
2. Start 2 or 3 makers in parallel, each with its own folder and its own direction. Each maker uses
   the `impeccable` skill for the look.
3. Tell each maker to write a large file in parts. A network break then loses one part, not the page.
4. Look at the screenshots of each mock yourself. Then put all of them in one plan, side by side,
   with one question: which one, or which parts of each.
