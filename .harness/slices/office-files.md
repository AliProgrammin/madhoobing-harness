# Office files change in front of the user, inside the app

**Status** ready - a step of the plan in project-list
**Plan** agreed - the user said start on 2026-12-25

**Outcome** The user opens a deck, a sheet or a document in Files, points at a part and writes what must change. The chat beside it changes the real file, and the user sees it at once.

## The way

The user's own app AI Workspace (a private repository) becomes the Office view of Files. It stays a project of its own, and the app gets a built copy, as with Interrogator.

- Known on 2026-12-25: it draws the real slides with LibreOffice, and the user can select a shape, words, an area or cells, edit by hand and undo each change. It also cuts and joins video. 150 of 150 tests pass, also with its 105 changes that are not committed.
- It runs a local server. `AIWS_SETTINGS`, `AIWS_ROOT` and `PORT` keep a second copy apart from the user's own.

## What is missing

1. A page mode without its own file list, tabs and chat, for the place in Files.
2. It must see a change that another program makes. Tried: a cell changed on the disk, and the open sheet stayed old for 5 seconds.
3. "Ask" sends the comment to the open chat of the project, with the file and the exact part.
4. Charts of a sheet show. LibreOffice drew one in 1.9 seconds, and it was right.
5. Undo also works for a change that the chat made.
6. The window looks right beside the dark app.

## Not used, and why

- Univer: the import and export of Office files is a paid part.
- `ranuts/document` (AGPL-3.0): it drew the chart of a sheet wrong, and it has no way to point and ask our chat.
- GenOffice (Apache-2.0): not tried. The next choice if AI Workspace cannot hold a real file.

## Acceptance examples

| Action | Expected | Observed |
| --- | --- | --- |
| Open a deck with a chart | The slide shows as in PowerPoint | |
| Click the chart, write "sort this", press Ask | The open chat gets the comment with the exact part, and the slide changes with no reopen | |
| Undo that change | The old chart is back, and the other slides are the same byte for byte | |
| Select four cells and ask for a total | The total is in the sheet, with a formula | |
| Type in a cell while the agent works on the file | No change is lost, or the app says why it waits | |
| Open a sheet with a chart | The chart shows | |

## Next

Build it after the step before it.
