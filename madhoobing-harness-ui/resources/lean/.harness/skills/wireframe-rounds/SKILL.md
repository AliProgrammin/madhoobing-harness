---
name: wireframe-rounds
description: Design a new app or screen with gray wireframes first. The user stops two times - once for the shape, once for the look. Use before any full mock, for a new app, a new screen or a redesign.
---

# Wireframe rounds

A full mock asks "do you like the look?" before "is this the right shape?". The user cannot answer
the first question while the second is open. So agree on the shape first, in cheap gray wireframes.
When the shape is agreed, make the real designs.

Evidence: in one session, 3 full mocks from one detailed brief took 54 minutes. The user rejected
all 3 as "too much and too alike". Then gray wireframes settled the same app in 18 minutes.

## Before the page - Pain points, not features

1. Write the user's pain points in the user's words. Take them from the request, the memory and the
   earlier plans.
2. Find the app that is closest to what the user wants. Ask for it, with a screenshot, only when the
   request, the memory and the plans do not name one. The question goes on the page of the first stop.
3. Do not copy the feature list of an older plan into the first wireframe. A feature from an older
   plan gets the question "Do you need this at all?" before it gets a box.

## First stop - The shape

1. Make 2 or 3 complete layouts in gray boxes, one HTML file for each, under 20 KB, in
   `.harness/state/wireframes/<screen>/`. Use the system font and one mark color only. The layouts
   differ in what comes first and where a thing is, not in decoration.
2. Run one user story through each layout, in steps (keys 1 to N).
3. Take a screenshot of each step. Look at each one, and fix what is wrong before the user sees it.
4. Open all layouts as full pages of one review with the `interrogator` skill. Put every layout
   decision on that page, each with your recommendation and its reason.
5. A note of the user overrides the option that the user picked. A "Yes" with a note that removes a
   part removes the part.
6. Write the decisions in the slice, and the ones that last in `docs/MEMORY.md`. A settled part does
   not come back as a question. Show gray boxes again only when an answer changes the whole frame.

## Second stop - The real designs

1. Make 2 or 3 directions of the agreed layout with the design skill that AGENTS.md names for you. Each one has its own
   idea, so that the user has a real choice.
2. If subagents make them, give each one the pain points, the agreed wireframe, the reference app and
   its own folder. Do not give a long feature list: one detailed brief makes them give the same answer.
   Tell each one to write a large file in parts, so that a network break loses one part only.
3. Look at the screenshots of each design yourself. Then open all of them in one review, with one
   question: which one, or which parts of each.
