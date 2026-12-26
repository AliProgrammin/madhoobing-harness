# The captain shows who works on what, and says less

**Status** working - steps 1 to 5 and 7 work. Open: the user test and the install of 0.12.0.
**Plan** agreed - the user said start on 2026-12-26
**User test** passed on 2026-12-26 - a fresh Claude Sonnet agent, 8 journeys, 7 defects, 6 repaired and one only explained. Open: see Limits
**Rounds** 1 of 3

**Outcome** You write one message for many projects. Each project gets its own order, the board shows who works on what, and the captain says each result at once in a few words.

You said: the captain does not keep track and report back, it feels like too much, and it makes one plan for all projects. I read all of its messages and orders of 26 December. You are right on each point:

| What you felt | What happened |
| --- | --- |
| "Not replying back" | It answered each message of yours. But one order has worked for 35 minutes, and the captain wrote only that it "still runs". It hears of a chat only at the end, and it hears nothing when you have that chat open yourself. |
| "Too much" | You wrote 6 messages. It wrote 17, about 2,950 words, and 9 of them were longer than 150 words. It told you 5 times about the same sign-in. Notes of the app also show in the chat as if you wrote them. |
| "One plan for all projects" | It gave the open pull requests of all your repositories to one project. That project then showed one plan with 8 questions about 7 projects, and one Start for all of it. |

## Plan

1. **The board.** It shows each order: the project, what the agent said last, and how long ago. An order that needs you is at the top with its own Answer button. You can open its chat or stop it there.
2. **The captain hears everything.** It hears when an order ends, also when you have that chat open, and when an agent waits for an answer.
3. **The captain says less.** One sentence when it sends work. When one project finishes, it says the result at once in at most 40 words, and it waits for no other project. It names a task for you one time. "Tell me more" gives the long answer. The notes of the app do not show as your messages.
4. **One order and one plan for each project.** The review page stays one page, and each plan on it has its own Start. You start one, and the others wait. This goes to all projects.
5. **Fewer questions.** What can be undone, such as closing an old pull request, the agent decides itself, and you see it in a list.
6. **I try it with real agents** in a copy of the app, look at it in three window sizes, and then install version 0.12.0.
7. **Clean-up.** The old report texts of the captain and the parts that the board replaces go away.

**I decided:** The board shows the last words of an agent, and no "3 of 5" bar. In 33 chats of the last three days, no agent made a list of steps, so such a bar would be invented. The words come from the chat itself, so the board costs no AI use. It gets the look of the app that you have now.

**Costs money or cannot be undone:** I buy nothing. The tests use a little of your Claude and Codex plans. The install closes the app for some seconds. I do it only when no agent works in it, and 0.11.0 stays as the way back.

## What works

| You do | You see |
| --- | --- |
| Ask for work in two projects | The captain writes "Sent to Orchard and Beacon." The board beside the chat shows both, with the last words of each agent |
| Wait | Orchard ends first. The captain says its result at once, in 13 to 17 words in our tries, while Beacon still works |
| An agent asks you something | The order goes to the top of the board with a button for each answer. The captain says "Harbor has a question for you." |
| Click an order | The last words of its agent, "Open the chat" and "Stop" |
| An agent leaves a command that still runs | The order says "Still runs" with the command, and not "Done" |
| "Take beacon off my list" | The list changes, and "Undo" puts it back in its place. The folder and the chats stay |
| Two plans wait in one project | The review page has one document for each plan, each with its own Start. A plan that you leave open waits. The page also shows on the left which other projects wait for you, and its end leads to the next one |

- The board and the hearing cost no AI: the app reads the chats that it has already (`src/shared/captain.ts`, `src/core/t3.ts`, `src/renderer/src/workspace/Board.tsx`).
- The captain changes the project list with the command `./projects` in its own folder (`src/core/captain-projects.ts`). Its guard allows that command, its memory and `graphify query`, and nothing else.
- The notes of the app to the captain have an id that starts with `harness-note-`, and the page hides them.
- A message that you send while an agent works shows one time from the send to the answer (two runs with a real agent). The two equal messages of 2026-12-26 were two sends.

## What the user test found

Codex could not start the app in its safety box, so a fresh agent did the test. Each repair has a test, or a step in `scripts/captain-check.mjs`:

- A note of the app showed as a waiting message of the user while the captain worked. Now the note comes after its turn.
- The board left out code, so a result such as "It printed:" had no end. Now the code stands in quotes.
- A second order in one chat showed the answer to the first one. Now it says "No words yet".
- An order with a command in the background said "Done". Now it says "Still runs".
- The folded board left an empty column.
- One time the captain started work again that the user had stopped. Now each note names what the user stopped, and its rules say to leave it. This depends on the model, so a script cannot prove it.
- Two tabs of one review page: the tab that did not send said that its answers are kept, and they were not. Now it says that they do not come back, and to copy them.

## Limits

- "Stop" ends the agent. It does not end a command that the agent left in the background, because T3 Code has no order for that. The user opens the chat and says it.
- Two questions in one call have no buttons on the board, only "Answer", which opens the chat.
- Nobody tried the captain with Codex as the agent of an order, or a permission request on the board.

## Checks

`npx vitest run` in `madhoobing-harness-ui`: 460 pass. The eight screen checks (`npm run check`) pass. With real agents: `scripts/captain-check.mjs` 22 of 22, `scripts/ask-check.mjs` 29 of 29, `scripts/t3-chat-check.mjs` 58 of 58, `scripts/chat-check.mjs` 23 of 23 with Claude and with Codex. Harness: 46 of 46 in each project. Pictures at 1080, 1440 and 1720 px are right.

Interrogator 1.2.1: 978 test files. Three files fail, and they fail the same without this change (`review-agent-gone-cli`, `loopback-proxy`, `wordAtPoint`). A web page from outside and another computer get an empty list or no answer when they ask which pages wait.

## From Infinitary

The user asked on 2026-12-26 to study how the captain works there (`infinitary-labs/infinitary-apps`, MIT). There "captain" is the user, and the "first mate" has the job of our captain. We take the ideas and no code:

- Each turn ends with one sentence of about 40 characters that says what took effect.
- The user is asked only when work cannot move without a decision, or when they must see a fact. Progress, retries and waits go to a quiet place, never in the talk.
- Each task belongs to one agent and comes back by itself. None waits for another one.
- A message about work that runs goes to the agent that has it, not to a new one.
- No finish estimates, and no activity that is guessed.
- A yes is kept, so the user is asked one time.

## Questions

**Where do you want to see who works on what?** The user answered on 2026-12-26: "A. Beside the chat - You see the chat and the board together. In another project, the captain's row in the list shows only "1 needs you, 2 at work".".

**When does the captain write to you?** The user answered on 2026-12-26: "Only when you must do something, or when all of your request is done - One message for a request in most cases.. Note: i want very high level messages , and if it is multiple projects whenever 1 of them finishes it should update me , so we cont and dont' wait for others, plz study the infintary repo that i started and how the caption owrks there".

**What may the captain do with your project list?** The user answered on 2026-12-26: "Add, move and remove projects, with Undo - Chats and folders always stay. This changes your rule that it only talks and sends work.".
