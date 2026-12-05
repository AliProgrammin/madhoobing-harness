---
name: product-discovery
description: Frame problems, map outcomes and opportunities (OST), write a 6-part value proposition, map user journeys, and rank risky assumptions. Use for new products, major features, or unclear scope.
menu: problem framing, opportunity mapping, value proposition, user journey, and risky assumptions
order: 10
harness: true
---

# Product discovery

Clarify what problem matters and what can fail before you write a spec or code. Run only the
sections that fit the risk and size of the work.

## 1. Frame the outcome and opportunities (OST)

Build a short Opportunity Solution Tree before you pick a feature:

1. **Outcome** - one measurable user or business result (not a shipped feature).
2. **Opportunities** - 3 to 5 unmet user needs, pain points, or friction points from real evidence.
   Keep each opportunity free of solutions.
3. **Solutions** - 2 to 3 candidate ways to address the top opportunity.
4. **Experiments** - the smallest check that tests a solution before full build.

## 2. Define the value proposition (6-part JTBD)

Fill each part in 1 to 2 lines:

- **Who** - the specific user or customer segment.
- **Why** - the job they try to get done.
- **What before** - the current pain, delay, or workaround.
- **How** - how this product or feature solves it.
- **What after** - the measurable result the user gets.
- **Alternatives** - what they use today, including doing nothing.

End with a 1 to 2 sentence value statement.

## 3. Map the user journey and friction

Walk one real user end to end across stages: discover, onboard, core task, and repeat or recover.
For each stage, list:

- **Touchpoint** - the screen, message, CLI, or external step.
- **User action** - what the user does to move forward.
- **Friction** - where users hesitate, fail, or drop off.
- **Opportunity** - the highest-impact fix for that friction.

## 4. Surface and rank risky assumptions

List the assumptions that must hold true for the work to succeed:

- **Value** - users care enough to adopt or pay.
- **Usability** - users can complete the task without help.
- **Viability** - business, legal, security, and cost limits hold.
- **Feasibility** - the team and stack can build and run it.
- **Go-to-market** (new products) - users can find and reach it.

Score each assumption on **Impact** (high or low damage) and **Uncertainty** (high or low
evidence). Prioritize high-impact, high-uncertainty items first. Pick one concrete test for the top
1 to 3 assumptions (prototype, data check, user check, or technical spike). State the clear pass or
fail bar.

## 5. Hand off

Put open product questions into one plan file for `./factory review`. Record settled product
choices with `./factory memory add`, then move to `spec`.
