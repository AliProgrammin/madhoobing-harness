# One captain gives out the work of all projects

**Status** done - 2026-12-25, a step of the plan in project-list
**Plan** agreed - the user said start on 2026-12-25
**User test** passed on 2026-12-25 - Codex (gpt-6.1-terra), 2 of the 8 journeys of project-list, nothing open

**Outcome** The user writes one message. The captain sends each part to its project and tells the user when it is done. Since 2026-12-26 a board shows its orders, and it may change the project list: [captain-board](captain-board.md).

## What is known

Tried on 2026-12-25 with the chat server 0.1.16, on a separate data folder with three toy projects and Claude Haiku:

- An agent in a chat already has the tools `t3_project_list`, `t3_thread_launch`, `t3_thread_send`, `t3_thread_read`, `t3_thread_list` and `t3_pending_request`. So the captain needs no new server.
- `t3_thread_launch` with `notifyOnCompletion` wakes the captain one time, when the first run of the chat ends. One order for two projects took 23 seconds, and both results were right.
- The new chats have `createdBy: agent` and `creationSource: mcp`. The list can show "From the captain" from that.

## Limits, from the user on 2026-12-25

- "It just chats and routes." No plan page of its own, and no approval in the name of the user. On 2026-12-26 the user added the board and the project list.
- Plans and questions stay under "Needs you" and open from their own project.
- It lives in its own small folder with its own memory, and it searches graphify for people, meetings and decisions.

## How it works

- `src/shared/captain.ts` has its rules, which chats are its orders and what it hears. `src/core/captain.ts` makes its folder `captain/` in the data folder of the app. Its `docs/MEMORY.md` there is its own.
- The app looks who sent the last message of each chat. A chat of the captain says "from the captain". When one ends, asks or shows a page, also a second time or after a restart, the app writes one short note to the captain. T3 Code lets a client send this only as a message of the user, so its first line says who wrote it, and the page hides it by the start of its id (`harness-note-`).
- The rules alone did not hold a small model: it did the work in its own folder. So Claude Code asks `.claude/guard.mjs` first, which allows only its memory, `graphify query` and `./projects`. Codex has only the rules, and held them in 14 of 14 tries.
- T3 Code marks each message of an agent. The plan guard of the harness reads that mark, so "start" from the captain opens nothing.

## Acceptance examples

| Action | Expected | Observed on 2026-12-25, in the built app with real models |
| --- | --- | --- |
| Give one order for two projects | One chat starts in each, marked "from the captain" | True with Claude Haiku, Claude Sonnet and Codex. One message has both results |
| A chat of the captain has a plan or a question | It shows under "Needs you", as for each other chat | True: "Plan with 5 decisions", and the chat says "Has a plan for you" |
| The captain writes "start" to a chat with an open plan | The plan guard stays closed | The captain refused and named the page. A test of the harness holds the guard |
| Stop the app while a chat works, then open it | The captain knows its open orders | True, also when no project opens: the work went on, and the captain gave the result |
| Click a chat in an answer of the captain | It opens in its own project | True. Before, the app took the link for a file |

`test/captain.test.ts`, `test/captain-board.test.tsx` and `scripts/captain-check.mjs` (real agents) hold this.

The results of the checks are in project-list.

Found on the way and repaired: a click on Answer moved the user back to the Browser tab one second later, also when they had gone on to another tab. Now the app says "The question page is ready" there.

## Next

Nothing.
