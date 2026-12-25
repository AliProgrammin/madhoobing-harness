# One captain gives out the work of all projects

**Status** ready - a step of the plan in project-list
**Plan** agreed - the user said start on 2026-12-25

**Outcome** The user writes one message. The captain sends each part to its project and tells the user when it is done. It does nothing more.

## What is known

Tried on 2026-12-25 with the chat server 0.1.16, on a separate data folder with three toy projects and Claude Haiku:

- An agent in a chat already has the tools `t3_project_list`, `t3_thread_launch`, `t3_thread_send`, `t3_thread_read`, `t3_thread_list` and `t3_pending_request`. So the captain needs no new server.
- `t3_thread_launch` with `notifyOnCompletion` wakes the captain one time, when the first run of the chat ends. One order for two projects took 23 seconds, and both results were right.
- The new chats have `createdBy: agent` and `creationSource: mcp`. The list can show "From the captain" from that.

## Limits, from the user on 2026-12-25

- "It just chats and routes." No side panel, no plan page of its own, and no approval in the name of the user.
- Plans and questions stay under "Needs you" and open from their own project.
- It lives in its own small folder with its own memory, and it searches graphify for people, meetings and decisions.

## Open points for the build

- The server wakes the captain only for the first run, "best effort". The app must also tell it when one of its chats ends again later.
- The plan guard opens when a message says "start" or "go". A message of the captain must never open it. Only the page or the user does. Hold this with a test.
- Codex as captain is not tried.

## Acceptance examples

| Action | Expected | Observed |
| --- | --- | --- |
| Give one order for two projects | One chat starts in each, marked "From the captain" | True on a separate server, without the mark |
| A chat of the captain has a plan or a question | It shows under "Needs you", as for each other chat | |
| The captain writes "start" to a chat with an open plan | The plan guard stays closed | |
| Stop the app while a chat works, then open it | The captain knows its open orders | |

## Next

Build it after the step before it.
