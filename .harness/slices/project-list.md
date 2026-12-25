# One captain for all projects, and a project list that folds

**Status** done - 2026-12-25. Version 0.10.0 is installed
**Plan** agreed - the user said start on 2026-12-25
**User test** passed on 2026-12-25 - Codex (gpt-6.1-terra), 8 journeys, nothing open
**Rounds** 3 of 3

**Outcome** Ali says one time what he wants, and the right projects start to work. He points at a part of a deck or a sheet, and it changes in front of him.

## Plan

I changed the plan to what you said. The captain only talks and routes, and the rest of the app stays as you like it. Office files open and change inside the app, with your own AI Workspace.

1. **The project list, as you agreed.** Projects fold with their chats, a finished chat says "New answer", and the five newest chats show first. You can rename, archive and move things, and make the list wider. Cmd+1, Cmd+K and Ctrl+Tab also work while you type. I install this part first, so that you have it at once.
2. **The captain.** It is one chat at the top of the list. You tell it what you want, it writes to the right projects, and it tells you when they are done. You can open each chat that it started. Plans and questions stay under "Needs you" and open from their own project, as today.
3. **Office files that change in front of you.** You open a deck, a sheet or a document in Files. You click a shape, cells or words, and write what you want. The chat beside it changes the file, and you see it at once. You close nothing and open nothing again. You can also type in it yourself, and undo each change.
4. **Adopt an old project.** When you add a folder, you can also choose "Put my old notes in order". An agent reads the folder and shows you a page with before and after. It moves files only after your yes, and it deletes nothing.
5. **Graphify is the first one.** I repair the graph and build it again. Then you get a page in that project with the new folder structure and the clean-up, before I move one file.
6. **Check and install.** I use all of it like a real user, at three window sizes, and then install the app again.
7. **Clean up.** The old Interrogator Inbox goes, with a copy first. The code of the old list goes. The old app 0.8.0 stays as the way back.

**What I found:**

- **AI Workspace** already draws the real slides, and you can point at a part and ask. Its 150 tests pass. Two things are missing: it does not see a change that another program makes, which is your "close and open again", and it shows no charts in a sheet. I add both.
- **Graphify** was last built some weeks ago. Its import steps stop with an error.

**I decided:**

- The captain has no side panel, no plan page and no right to approve something. It gives your words to the project, and it never says "start" in your name.
- AI Workspace stays a project of its own, and the app gets a built copy of it, as with Interrogator. It has 105 changes that are not committed. I commit them first, on this Mac only.
- One chat for a file: the chat of the project that is open, not a second one beside it.
- Cutting and joining videos comes with AI Workspace, because it can do that already. I add no other video program now.
- After graphify, each other old folder moves only when you press the button.

**Costs money or cannot be undone:** I buy nothing. The captain and its chats use your Claude and Codex plans. Each install stops the app for some seconds and waits until no agent works in it. The first one also closes an open page of another project. Nothing is typed there, and its questions stay under "Needs you". Nothing from graphify goes into the public repository of the app.

## Questions

These two drawings show how it works. Open one, press **Esc** to use it, and then press the keys 1 to 6. Without Esc, a click makes a comment. They are gray because only the place of things matters. The names and numbers are examples.

![The captain talks to you and to the projects](../state/wireframes/round-3/captain.html)

![A deck and a sheet inside the app](../state/wireframes/round-3/office.html)

**Where does the captain live, so that it knows your work?** The user answered on 2026-12-25: "In its own small folder, and it searches graphify - It starts fast and stays clean. When you name a person, a meeting or a decision, it looks in the graph first.".

## Answers of the user on 2026-12-25

- Home of the captain: "In its own small folder, and it searches graphify". Then "Start" for the whole plan.
- Which projects are folded at the start: "You decide". All are open the first time. Then each project stays as the user left it.
- Old chats: "Show the five newest, and the rest with one click". Nothing leaves by itself.
- The old Interrogator Inbox: "Remove it". One entry goes from the settings of each of the three programs, with a copy first, and then its old folder.
- Place of the captain: "First row of the list". It is a project of its own with its own memory: "I think this is the best way".
- Power of the captain: "It just chats and routes to projects. I do not want to mess too much with the current setup, I like it." And: "I talk to him and then he talks to the projects, nothing more or less. The plans should open from the project itself."
- Office files: "In an editor inside the app". The pain: "Excel and PowerPoint are not built for work with an agent. You must close and open them again, and I cannot select a component and comment on it, and then the AI executes."
- The graphify project needs "a lot of fixing": the graph, the folder structure and a clean-up.

## Acceptance examples

The other parts have their own slices: [captain](captain.md), [adopt](adopt.md) and [office-files](office-files.md).

| Action | Expected | Observed |
| --- | --- | --- |
| Fold a project and start the app again | It stays folded, with its count and its dot | True in the built app, also after a restart |
| An agent finishes in a chat that is not on the screen | "New answer" in the list and on the home page, until the chat opens | True in the tests of the list and the home page |
| Archive a chat, then press Undo | The chat goes and comes back | True with the real chat server, also from "Archived chats" |
| Archive a chat that works | Not possible | True: the menu line is gray and says why |
| Press Cmd+2 while you type in the chat | The second project opens | True: the page of the chat gives the key to the app |

## Checks on 2026-12-25

| What | Result |
| --- | --- |
| Types, lint and tests of the app | Clean, 449 passed |
| The eight screen checks (`npm run check`) | 307 of 307 steps |
| The chat with real agents (`npm run check:agents`) | 64 of 64 steps |
| A tester that did not build it, 8 journeys in the built app | All right: chats, captain, sheet, deck and letter, plan page, old notes, videos and changes, small and large window |
| Pictures at 1080, 1440 and 1720 px | Right |

The tester and the checks found these, and all are repaired:

- A plan page that opened from the home page went back to the Work tab when the first chat started.
- Text that a person typed while a file was saved counted as saved. Now each save waits for the one before it.
- The gaps of the Office server, in [office-files](office-files.md).

**A mistake of the check:** a test copy opened the plan of a made-up project, "old-bakery", in the browser of the user, and it was answered there. The switch `NO_BROWSER` does nothing. All checks use `INTERROGATOR_BROWSER=none` now.

## Next

Nothing. 0.10.0 is installed since 2026-12-25 18:57, and the open review pages of other projects stayed open. The captain has the place of the graph in its own memory and can search it. The old Inbox is gone, with a copy in `.harness/state/inbox-backup/`. The old apps 0.8.0 and 0.9.0 are in `dist/backup/`.
