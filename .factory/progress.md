# Progress

The latest report is at the top. Each one says what you asked for and where it stands.

## 2026-09-03 20:10 - F015
You asked for: the harness runs on a machine with nobody at the keyboard
- One line in .factory/config, mode: cloud, and every question the agent has goes to an outbox file instead of the screen, marked for you or for the requester.
- Two guards run only in cloud mode: one catches the agent asking on screen and redirects it to the outbox, one refuses force pushes, pushes to main, drops, truncates and anything naming production.
- Next: the bridge reads that outbox and posts to Orbit. It starts when the machine has your credentials and Orbit has its workspace.

## 2026-09-03 19:46 - F014
You asked for: tickets that reference the artifacts that verify them
- A ticket now has an Evidence section: one line per proof file, with what it shows, and a mark when the file lives on this machine only.
- Files named with the ticket id under .factory/artifacts attach themselves when the ticket moves to review or done. Anything else: ./factory ticket evidence <id> <path> "<what>".
- Next: the app shows the evidence in the ticket modal. That build starts now.

## 2026-09-03 10:38 - B008
You asked for: the progress report I asked for, in the chat
- The report was written to the file every time, but never put in the reply, so you never saw it.
- Now the command itself tells the agent to put the bullets in its reply, and the agreement says the same.
- Your projects get this on their next update, and the running Agentic-lab session gets the command's line at once.

## 2026-09-02 12:17 - B007
You asked for: grill me while I am with it, one approval, then leave
- The agreement and every skill now say the same thing: before the handoff ask, after it record the question and keep going.
- Two blind checks found 14 sentences that still said stop and ask. All fixed. No third check, by your two-round rule.
- Your projects get this on their next update.

## 2026-09-02 12:07 - F010
You asked for: the app tells me when a project's harness is old and lets me update it
- Opening a project on an old harness shows a modal on its own, naming what the update brings.
- You choose: update now, see what changes first, or not now. Not now is remembered for that version.
- If your git tree has uncommitted work, the modal says so before you click.
- Next: open one of your projects in the app to see it.

## 2026-09-02 12:02 - F012
You asked for: a progress report I can read when a ticket finishes
- Every finished ticket now prints a few plain bullets like these and keeps them in .factory/progress.md.
- The Stop hook commits that file with the board.
- Next: the app shows it, when you ask for that.
