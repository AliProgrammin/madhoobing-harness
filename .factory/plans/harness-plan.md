# Harness plan

The harness is good. Three things hold it back: agents wait for you too long, they do less than they can, and a few real bugs can waste work.

## 1. Speed: a ticket is fast, the waiting is slow

- One ticket takes 24 minutes (the middle case).
- 83% of session time, the agent waits for your next message.
- 62 hours were blocked on 51 questions to you.
- 69% of the time, only one agent runs.

## 2. Behavior: why it sometimes feels like the AI is bad

Out of your 1,627 messages in 30 days, 168 correct the agent.

| Reason | Count | Your words |
|---|---|---|
| It guessed wrong | 34 | "no i mean the sync between the data from igrafx" |
| It said "done", and it was not | 28 | "are we going to make it work or not?" |
| Too long, too much jargon | 20 | "im not gonna read all of that" |
| It gave its work to you | 16 | "why u cannot test this with playwright?" |
| The result looked bad | 14 | "we need to fix the whole app man" |
| It waited for a "go" | 13 | "which part of ur instructions tells u that u need my go?" |

A rule with a real check behind it works. A rule that is only text is often ignored. So each fix gets a check.

## 3. Five real bugs

1. Two agents can build the same ticket.
2. An update deletes a project's own skill lines.
3. After a question to you, the stop hook pushes the agent on.
4. An old version can downgrade a project.
5. A half release passes the tests.

The board, the memory, the parallel slots and the upgrade of tickets are solid. The full test suite passes.

## 4. Before and after

| Now | After |
|---|---|
| The agent has a question and waits for hours | It notes the question, does the other work, asks in one batch, and you get a notification |
| It asks you to make test data by hand | It makes its own test account and tries its own tools first |
| "Done" means the command passed | "Done" means it saw the feature work on the real site |
| One agent works, the main agent watches | Tickets that do not touch each other run side by side |
| Long replies with new names | The answer first, short, each new name explained once |
| "Go sleep", then it stops on an expired login | Before you leave, it shows every login and when it expires |

## 5. The order

1. **Today:** fix the full memory, block downgrades, Chrome off, reinstall the app.
2. **Safe releases:** one release command, and tests that catch a half release.
3. **Speed and behavior:** questions, test accounts, "done", side-by-side work, the update fix.
4. **True record:** retire about 37 old decisions, fix the text that is wrong.
5. **The rest:** smaller bugs and security gaps.
6. **Roll out and measure:** all projects, then the same two studies again.

## 6. Your call

1. Start step 1 today? **Recommended: yes.**
2. A question does not stop the other work? **Yes.**
3. The app notifies you when an agent needs you? **Yes.**
4. Agents make and use their own test accounts? **Yes**, never for your own accounts.
5. Is the cloud runner gone for good? If yes, I remove its old decisions and its code.
6. Build the new editor from mock A with change tracking? **Yes**, after step 3.
