---
name: design-mock
description: Build a standalone high-fidelity mock of a UI and put it in front of the user at once, before approval and before any of it is implemented. It needs no approval. Use when a feature has a user-facing surface, when the user asks for a mock, prototype or design, or before writing tickets for anything with screens.
menu: a clickable high-fidelity mock in front of the user before anything is implemented
order: 9
harness: true
---

# Design mock

A **mock** here is the real interface with fake data behind it, never a sketch of one. It opens in a
browser, it responds to clicks, and it looks like something already shipped.

It stands alone. The user opens the mock and meets the product: no review tool frames it, no plan
surrounds it, nothing on screen but the thing itself. Planning and discussion belong to
`plan-review`; this is the product.

Spend real effort here. The mock is the cheapest place the design will ever change, and every
decision left vague in it gets made accidentally at build time by whoever is typing.

## 1. Ground it before you style it

Read the `frontend-design` skill and take your aesthetic direction from it. Ground that direction in
the subject: what this product is, who opens it, and what they feel when it works.

**Done when:** you can name the direction in one sentence and say what it rules out.

## 2. Build it as something that opens

One self-contained HTML file per screen family, with CSS and JavaScript inline, written to
`.factory/artifacts/design/<feature>.html`. Self-contained means the user double-clicks it and the
product is there.

The file is the deliverable, and it stays in the project: the artifacts panel shows it, the user
opens it locally, and the next session still has it. Publishing it to claude.ai as an Artifact or to
any other host puts the design somewhere the project cannot reach and a third party can.

Reach for a local server only when the mock genuinely spans several pages and assets:

```
python3 -m http.server 4300 --directory .factory/artifacts/design
```

Fake the data, never the interface. Real names, real sentences, plausible dates, believable
quantities. Lorem ipsum hides exactly the problems a mock exists to surface: the headline that wraps,
the column that overflows, the button whose label is longer than its box.

**Done when:** opening it shows a product with nothing missing and nothing placeholder.

## 3. Build the journey, not a screen

A single screen at rest is the easy case and the one that lies. Every state a real user reaches is
part of the design:

- **Empty**, before there is any data. The first thing every user sees and the last thing anyone
  designs.
- **Loading**, and what holds the layout still while it happens.
- **Error**, carrying what the user does next.
- **Full and overflowing**: the longest name, the hundredth row, the narrow window.
- **The way in and the way out**: how they arrived, and where they go after.

Make each reachable by clicking, so the user walks the journey instead of being told about it.

**Done when:** every state above exists in the mock and can be reached without you narrating it.

## 4. Critique it as someone using it

Read your own mock back as a person with a task, not as the person who built it. Answer each of
these out loud:

- Can every action be reached by keyboard, with focus visible at each step?
- Does every control say what it does, and does every image carry its meaning in text?
- Is anything communicated by colour alone?
- Is the smallest text still legible against its background?
- Does the primary action win against everything competing with it?
- Where would a first-time user hesitate?

Fix what fails before you show it. A critique you carry out after the user has seen it arrives too
late to be design.

**Done when:** every question above has an answer you would defend, and each failure is fixed.

## 5. Put it in front of them and iterate

Open it, say what you are unsure about, and take their reaction. Change the mock, not the
conversation: they should see the difference rather than read a description of it.

**Done when:** the user has walked the journey and agrees the design.

## 6. Hand it to implementation

Each agreed screen becomes a "Done when" line on a ticket, and the mock's path goes on the ticket
too. Anyone building a screen opens the mock first.

**Done when:** the tickets carry the design, and the mock file stays in
`.factory/artifacts/design/` as the record of what was agreed.

## Building from it

The mock is the **floor**: the agreed direction and the standard to clear, and the product is
expected to go past it.

What the user approved is a design - the layout, the hierarchy, the states, the vocabulary, the way
it feels to move through. They approved a mock, and a mock is what they saw. The product is
recognisably that design, executed better: real data where fake data stood, real edges the fake data
never reached, the polish a static page had no reason to carry.

Where the product needs something the mock skipped, build it. A gap in the mock is a gap in the
mock - the fake data ran out, or the screen was drawn before that case existed. Treat it as
something to fill and say what you filled, in your report rather than in a question.

Where the real thing forces a change - a list that turns out to be a thousand rows, a control the
platform draws its own way, a state nobody had thought of - make the change the design would have
made, and name it when you report.

**Done when:** someone who agreed the mock recognises the product immediately, and every place it
went further is named.

## The bar

A stranger opening the mock should assume they are looking at a real product, and only discover
otherwise when the data stops making sense.
