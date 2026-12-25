# Interrogator has our icon, colors and icons, and shows a pasted picture

**Status** done - Version 1.1.0 is live on this Mac since 2026-12-25. A page that was open before stays on 1.0.0.

**Plan** agreed - the user said start on 2026-12-25, on the report page, with these comments: "can we fix this in interrogator? also it does not show indication that an image is pasted", and "here I want the icon and colors, change all the other icons, keep functionality, I want it to be our product"

**Outcome** Ali pastes a picture in a comment and sees it at once, also with a narrow side panel. The page looks like one product with the Harness app.

## Acceptance examples

| Action | Expected | Observed |
| --- | --- | --- |
| Drag the left side to its smallest width | Agent, Contents and Files are all visible and work | Yes. At 160, 184 and 200 px the three tabs are icons with a tooltip, and each one opens. In 1.0.0 "Files" was cut off there. The right side of the code review does the same |
| Paste a picture in a comment | A small preview shows at once, and stays after a reload | Yes, in each comment box of a plan, a mock, a question and a code review, also while it is saved, after a reload and with a narrow or closed panel. A picture that is not saved says why |
| Send two comments with one picture each | The agent reads which picture belongs to which comment | Yes. Each comment and each answer has its picture paths below it, and `questions.mjs` still reads them. In 1.0.0 all pictures were in one list at the top |
| Open a plan and a code review | Our icon is before the name, in our colors | Yes. The octopus with the magnifier is before the name in both, on the end page and in the help, sharp at 1x and 2x. Navy, violet and cyan, dark and light, at 1080, 1440 and 1720 px: no text has a contrast below 4.5, except in 4 disabled controls. In 1.0.0 only the name |
| Use each button and shortcut | It works as before, with a new icon | Yes. In 24 screens each control has the same name and tooltip as in 1.0.0, only the picture buttons have clearer names. 37 shortcuts have the same effect in both versions: 21 change the page, 16 show nothing on the start screen in either. Not tried in a browser: the call flow and a comment in the guide |

**User test** passed on 2026-12-25 - the live copy, opened through the harness: paste a picture, reload, send, and the agent reads the comment with its picture

A pasted picture is now saved in `~/.interrogator/pictures`. Before, it was in the temporary folder that macOS empties after some days.

Checks: the full tests pass, and only the 4 files fail that failed before. A clean clone installs, builds and passes the type check.

## Next

- To go back: `~/.local/bin/interrogator` points to `~/.local/share/interrogator-3`. Point it to `interrogator-2` with the version 1.0.0.
- The Inbox of the first version still starts when Codex, Cursor or Pi start, from the entry `interrogator-inbox` in their settings. The entry uses `~/.local/share/interrogator-stable`. Remove the entries after a word of the user, then that folder.
