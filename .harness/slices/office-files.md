# Office files change in front of the user, inside the app

**Status** done - 2026-12-25, a step of the plan in project-list
**Plan** agreed - the user said start on 2026-12-25
**User test** passed on 2026-12-25 - Codex (gpt-6.1-terra), 3 of the 8 journeys of project-list, nothing open

**Outcome** The user opens a deck, a sheet or a document in Files, points at a part and writes what must change. The chat beside it changes the real file, and the user sees it at once.

## How it works

- The page is the user's own Office editor, a private repository. The app gets a built copy in `resources/office/`, which Git ignores: `npm run office -- <its built folder>`. A clone without the copy shows the plain view, as before.
- `src/core/office.ts` starts the editor's server on this computer, only when a file opens, and only for the folders of open files. Each start has a new key, and the server answers only a page that has it.
- The server refuses a path or a link that leaves the project, a file with passwords, and every kind of file that is not an Office file or a video.
- `OfficeView.tsx` shows its page in Files. The page and the app send each other only short messages: ready, a key, and "Ask" with the file and the exact part.
- "Ask" writes to the open chat of the project. The message names the file, the part and a small tool. The agent changes the file with that tool: `look`, `view`, `edit`, `help`.
- One change at a time for a file: the page and the tool of the agent take the same lock, so no change is lost when both write at the same moment.
- The page follows the disk, so a change of any program shows at once. Undo works for a change by hand and for a change by the agent.
- A changed cell gives each formula that uses it its new result, on the page and in the file, so another program reads the right total too. A result that nobody can work out is removed and never shown old.
- Videos open as before, with one more button: "Cut or join".

## Not used, and why

- Univer: the import and export of Office files is a paid part.
- `ranuts/document` (AGPL-3.0): it drew the chart of a sheet wrong, and it has no way to point and ask our chat.
- GenOffice (Apache-2.0): not tried. The next choice if our editor cannot hold a real file.

## Limits

- A deck needs LibreOffice on the Mac. Without it, the page says so.
- The browser version has the plain view, because the editor runs on the computer of the user.

## Acceptance examples

| Action | Expected | Observed on 2026-12-25, in the built app with Claude Sonnet |
| --- | --- | --- |
| Open a deck with a chart | The slide shows as in PowerPoint | True, drawn by LibreOffice, at 1080, 1440 and 1720 px |
| Click the chart, write "sort this", press Ask | The open chat gets the comment with the exact part, and the slide changes with no reopen | True, 12 seconds after the comment |
| Undo that change | The old chart is back, and the other slides are the same byte for byte | True. A test of the editor holds the bytes |
| Select cells and ask for a total | The total is in the sheet, with a formula | True, for three columns, after 8 seconds |
| Change a number that a total uses | The total follows, and the file has the new result | True. The first run of the check found the old total, and the editor is repaired |
| Type in a cell while the agent works on the file | No change is lost, or the app says why it waits | True, both changes are in the file |
| Open a sheet with a chart | The chart shows | True |
| Ask a question about words in a document | An answer in the chat, and no change | True |
| Join two videos | A new file, and the old ones stay | True, and it shows in the list of files |
| Open a file outside the project through the page | Refused | True: a path with `..`, a link, a settings file, a password file, another spelling of the address, another website, and a program without the key |
| The page and the agent change one file at the same moment | Both changes stay | True in 122 tries with sheets, documents and decks, also with an old lock of a program that stopped |

`test/office-editor.test.ts`, the Office steps of `scripts/editor-check.mjs`, `scripts/packaged-check.mjs` and step 10 of `scripts/t3-chat-check.mjs` hold this. The results of the checks are in project-list.

**Second check** on 2026-12-25 - Claude Sonnet as a fresh reviewer, because the Codex reviewer refused the cases about permissions. It proved four defects: another spelling of an address gave the list of files, a link led out of the project, a password file could be read, and a change was lost when the agent and the page wrote together. After the repair it found four smaller ones: a link with the name of our temporary file, an old lock that two programs removed together, an empty lock, and one file under two spellings. All eight are repaired. Each has a test that fails with the old code, and the scripts of the reviewer find nothing more.

## Next

Nothing.
