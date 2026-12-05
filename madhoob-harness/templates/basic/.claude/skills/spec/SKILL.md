---
name: spec
description: Write a lean 1 to 2 page PRD, prioritize features by impact and effort, and write INVEST stories. Use before creating tickets or milestones.
menu: lean PRD, feature prioritization, and user or job stories with acceptance criteria
order: 11
harness: true
---

# Spec

Turn settled product direction into a clear, buildable specification and testable work items.

## 1. Write a lean PRD (1 to 2 pages)

Keep the first draft short. When the user asks or complexity demands it, expand the draft. Use 7
sections:

1. **Summary** - the problem, the change, and why now in 2 to 3 sentences.
2. **Objective** - the target outcome and how to measure it.
3. **Users and value** - who uses it and the 1 to 2 sentence value proposition.
4. **Scope** - the concrete user flows, key states, data or API contracts, and edge cases.
5. **Non-goals** - what this release leaves out on purpose.
6. **Risks and dependencies** - external systems, security or data limits, and open blockers.
7. **Release plan** - the smallest end-to-end first slice, then follow-up milestones.

## 2. Prioritize features

When multiple candidate features compete for the release, rank them on:

- **Impact** - effect on the stated objective.
- **Effort** - build and verification cost.
- **Risk** - technical, security, or user uncertainty.
- **Alignment** - whether it is required for the first end-to-end slice.

Pick the smallest set that delivers the core outcome end to end. Put the rest in a later milestone
or under Non-goals.

## 3. Write stories and acceptance criteria

Choose the story form that fits the work:

- **User story** (persona-driven flows): `As a [user], I want [action], so that [outcome].` Check
  INVEST: Independent, Negotiable, Valuable, Estimable, Small, Testable.
- **Job story** (context-driven flows): `When [situation], I want to [motivation], so I can [outcome].`

Give each story observable **Done when** lines:

- Exact user input or trigger and visible system result.
- Persistence, permission, and error handling for invalid or empty states.
- No vague words like "fast", "clean", or "works well" without a measurable check.

## 4. Hand off

Put the spec in `.factory/plans/` for `./factory review`. Once approved, create milestones with
`./factory milestone new` and tickets with `./factory ticket new`. Copy each **Done when** line
directly into its ticket.
