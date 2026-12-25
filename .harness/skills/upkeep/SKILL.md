---
name: upkeep
description: Clean up as a part of each plan, note what needs care, and keep the documents in docs/ true and small. Use when you write a plan, when the user asks to clean up a project or to remove dead code, when other work shows you dead code, a flaky test or another item of the notes table, when a plan ends, and when you write or correct a document in docs/.
---

# Upkeep

## Documents

`docs/` holds what a reader must know and cannot see in the code: who the product is for, what must never happen, which look is right. The code, the slices and Git hold the rest.

| Document | It answers | Read it before you change |
| --- | --- | --- |
| `docs/PRODUCT.md` | Who uses it, for what, what success is, what we do not build, our words | What a person can do |
| `docs/DESIGN.md` | The feeling, colors and type, what must stay | A screen |
| `docs/SECURITY.md` | What we protect, who may do what, what must never happen, what is safe | Sign-in, data, money or an outside service |
| Another one, for example `docs/SALES.md`, `docs/HR.md`, `docs/MARKETING.md` | The same for that part of the work | That part |

**Start small.** A project starts with PRODUCT.md. Add the next document when a task needs an answer that no document holds. Copy the form from [forms](forms/), fill it from the code, the slices and the memory, and delete each part that has no answer yet. The user corrects your draft on a review page.

**Keep it true.** When your change makes a line untrue, correct the line in the same work and say so in one sentence. Only the user changes a line under "What must never happen".

**Keep it small.** One document has at most `documentLimitChars` of `.harness/config.json`, about one page. The end-of-turn hook reports a document above the limit. Then do the first of these that fits:

1. Cut what the code, a test or another document already says.
2. Cut what no longer changes a decision.
3. Move one part to a folder with the same name, `docs/product/pricing.md`, and leave one line with its link in `docs/PRODUCT.md`. The limit is the same for each part.

Proof, logs, screenshots, meeting notes and results are not documents. Proof goes in the slice as text, and its files go to `.harness/state/`.

## Notes while you work

Finish your own task. When you see one of these on the way, add one line to `.harness/slices/upkeep.md`:

| Note | You saw this |
| --- | --- |
| Dead code | Nothing uses a file, a function or a setting |
| Odd input | A form, an import or an API changed, and nobody tried odd input |
| Old experiment | A switch is on for everybody, and the old way is still in the code |
| Flaky test | A test failed and then passed with no change |
| Slow check | The project check is clearly slower than before |
| Heavy build | The build is clearly larger than before |
| Untrue document | A document says something that the code does not do |
| Loose work | A branch, a worktree or changed files that no open slice names |

The line is `- 2026-12-24 Dead code: src/old-cart.ts - no import in src, test or scripts`. A line without its proof is a guess, so leave it out. Make the file when it is missing:

```md
# Upkeep

**Status** later - Each new plan takes a clean-up step from these notes.
```

## Clean up in each plan

The user starts an agent for a feature and expects that it also sees what is left over here. So when you write a plan, read the notes and run `git status` and `git worktree list`. Then put in the plan:

1. **One clean-up step**, with the things that go, in words that the user knows: "Remove seven old dashboard parts that no page shows". Take each note that touches the part you change, and each dead code note whose proof is still true. "Start" agrees to this step too.
2. **One line for the rest**: how many notes stay, and why.
3. **A question** only for what the user must decide: data, money, a promise, or work of another person or agent.

No note that fits: leave the step out. The user asks only to clean up: the notes are the plan. A small change without a plan: do the change only.

Do the step last, after the features work. Delete each note that you finished, and the file when no note is left. After a "no" of the user, delete the note and write one memory line with the reason.

When the plan ends, add what you saw on the way to the notes.

**Delete dead code** in its own commit, so that one command brings it back. It is dead when a search for its name finds nothing in the code, the tests, the scripts, the build and deploy files and the documents, also as text for a dynamic import or a route, and no other project or person calls it from outside. Run the full suite before and after, and compare.
