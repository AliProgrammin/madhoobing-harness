---
name: grill
description: Turn a vague requirement into something buildable by alternating grilling with research, so most open questions get answered without asking the user. Use before writing tickets, when a request is underspecified, at the start of a milestone, when a plan still has open questions, or when a feature has a UI that should be mocked before it is built.
menu: turning a vague requirement into buildable tickets, by research before asking
order: 1
harness: true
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

- **The internet.** How similar things are built, and what the best practice is.
- **The codebase.** How does it already solve this shape of problem? Existing conventions beat your
  defaults.
- **The project's own docs**, README, CI config, and `.factory/memory.md` for decisions already made.
- **Dependency docs**, for what the libraries in use actually support.
- **The web**, for anything still open.

Then check the access the work will need: the accounts, services, repositories, API keys and
permissions. Try each one now. A missing one is a question for the user pile, asked in the same
batch as the product decisions. Met mid-build instead, it stops the work with nobody there to
answer.

**Done when:** every research question is answered with a source you can point at, or proven
unanswerable and moved to the user pile, and every access the work needs is tried or asked for.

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

A settled requirement is not a settled interface: two people can agree on every line of "Done when"
and still picture different screens.

Ask once and offer: *"This has a UI. Want a mock before I build it?"* A mock costs one round trip
and buys back the far more expensive one where the feature is built and looks wrong. Take their
answer either way, and use the `design-mock` skill if they want one.

**Done when:** they have walked an agreed mock, or said they did not want one.

## 6. Write it down

Turn the settled requirement into tickets. Each "Done when" line comes from the grilling: it is
the observable answer to "what proves this worked".

Cut the tickets as vertical slices, never as layers. A slice crosses every layer the feature needs -
data, service, UI - and ends in something a person can see or run. The first slice is the thinnest
path through all of them, a tracer bullet, and the later slices widen it. A ticket named after a
layer ("the API returns the list", "the schema", "the frontend") is the smell: an agent builds it
layer by layer, gets no feedback until the last one, and the person reviews nothing real until the
end. A slice a day beats a layer a week.

Record any product decision the user made in `.factory/memory.md` as you go.

**Done when:** the tickets cover the whole requirement, and someone who was not in the conversation
could build from them.

## 7. Show the plan, get the one go, say so

Put the plan in front of the user as a page they can annotate: the `plan-review` skill has the
how. This is the one approval, and it comes at the end of grilling, not as a second stop later.
Apply what they mark, and when they say go, print exactly this line:

```
Grilling done. Moving to implementing.
```

That line is the handoff. From it on, the user can leave: you do not stop for a question grilling
could have asked. A question that truly could not have been asked goes through
`./factory ticket wait`, and the rest of the goal goes on.

**Done when:** the user said go, the line is printed, and the first ticket is in progress.

## The point

Every question you answer by research is a round trip the user did not have to make. Grill the
user for the details only they can give.
