---
name: grill
description: Turn a vague requirement into something buildable by alternating grilling with research, so most open questions get answered without asking the user. Use before writing tickets, when a request is underspecified, at the start of a milestone, when a plan still has open questions, or when a feature has a UI that should be mocked before it is built.
---

# Grill

A requirement arrives underspecified. **Grilling** is the interrogation that turns it into something
you can build without guessing.

The loop is grill -> research -> grill -> research. You alternate because every answer changes what
is worth asking next, and a question you could answer yourself is one the user should never see.

Run it until the requirement is settled, then write tickets.

## 1. Grill the requirement

List every question whose different answers would change what you build. Push on:

- **Scope** - what is explicitly not included?
- **Behaviour at the edges** - empty, huge, concurrent, offline, unauthorised, already exists.
- **Contradictions** - two parts of the request that cannot both be true.
- **Silent assumptions** - what is being taken for granted that might not hold here?
- **Done** - what observable thing proves this worked?

Then split the list in two: questions **research can answer**, and questions **only the user can
answer** because they are product decisions.

**Done when:** every question is in one of those two piles. A question you cannot place is a
question you have not made specific enough.

## 2. Research

Answer the first pile yourself. In order, stopping when you have it:

- **The internet** what are similar things and how are they implemented best practices and so on
- **The codebase.** How does it already solve this shape of problem? Existing conventions beat your
  defaults.
- **The project's own docs**, README, CI config, and `.factory/memory.md` for decisions already made.
- **Dependency docs**, for what the libraries in use actually support.
- **The web**, for anything still open.

**Done when:** every research question is answered with a source you can point at, or proven
unanswerable and moved to the user pile.

## 3. Grill again

Research always creates new questions. An answer that closes one branch opens two more, and the
second round is usually where the real ambiguity surfaces.

Go back to step 1 with what you now know.

**Done when:** a full round produces no new research questions. Not when you are bored of the loop.

## 4. Ask the user once

Batch every remaining product decision into a single message. Do not trickle them out one at a
time.

For each: state the question, the options you found, what each costs, and your recommendation.
A question with no recommendation attached is more work for the user than it should be.

**Done when:** you have asked once and got answers, or the pile was empty and you asked nothing.

## 5. Design it, if a user will see it

A settled requirement is not yet a settled interface. Two people can agree on every line of "Done
when" and still picture different screens.

**Ask first, once, and offer:** *"This has a UI. Want a mock before I build it?"* A mock costs a
round trip and buys back the far more expensive one where the feature is built and looks wrong. Take
their answer either way.

If they want one, use the `frontend-design` skill and build it as real HTML, with CSS, and JavaScript
where the interaction is the thing being decided. Write it to
`.factory/artifacts/design/<feature>.html`, then show it with the `plan-review` skill so they can
annotate the mock itself.

Design the whole journey, not one screen. Every state a real user reaches is part of it:

- The empty state, before there is any data. It is the first thing every user sees and the last
  thing anyone designs.
- Loading, and what holds the layout still while it happens.
- The error, with what the user does next.
- Full, long, and overflowing: the longest name, the hundredth row, the narrow window.
- The path in and the path out. How they arrived here, and where they go after.

Then read your own mock as someone using it:

- Can it be driven by keyboard alone, and is focus visible at every step?
- Does every control say what it does, and does every image carry its meaning in text?
- Does colour ever carry meaning on its own?
- Is text still legible against its background, at the smallest size you used?
- Does the primary action stand out from everything competing with it?

**Done when:** they have seen the mock and agreed it, or said they did not want one. Each agreed
screen becomes a "Done when" line, so the interface is part of the requirement rather than something
invented at build time.

## 6. Write it down

Turn the settled requirement into tickets. Each "Done when" line comes from the grilling: it is
the observable answer to "what proves this worked".

Record any product decision the user made in `.factory/memory.md` as you go.

**Done when:** the tickets cover the whole requirement, and someone who was not in the conversation
could build from them.

## The point

Every question you answer by research is a round trip the user did not have to make. Grill the user to get the required details from him
