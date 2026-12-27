# A link in the chat opens

**Status** working - repaired and checked in 0.12.1. The installed app is still 0.12.0

**Plan** not needed - the user reported a defect, and the repair is small

**Outcome** You click a web link in a reply, and the page opens where you chose: in your own browser or in the Browser tab.

## What was wrong (2026-12-27, seen in a hidden test copy with a real reply)

- **A click did nothing.** A link in the chat asks for a new window. The chat page had no permission for that, so Electron dropped the click before our code saw it. "Open in system browser" in the right-click menu failed in the same way.
- **With "The Browser tab" as the choice, a page went to the wrong project.** The app gave it to the project whose Browser tab showed last, not to the one on the screen.
- **"Open in integrated browser" opened the browser of T3 Code** inside the chat column. It covered the chat and stayed at "Connecting...".

## What works

| You do | You see |
| --- | --- |
| Click a web link in a reply | The page opens in your own browser or in the Browser tab, as Settings says |
| Right-click, "Open in integrated browser" | The Browser tab of the project shows the page |
| Right-click, "Open in system browser" | Your own browser shows the page, whatever Settings says |
| Click a link in the captain's chat or on Home | Your own browser shows the page, because these two have no Browser tab |
| Click a mail address | Your mail program opens |

## Checks

- Before the repair 1 of 6 kinds of links opened. After it all 6 did, and also the captain, a mail address and a refused file address (hidden test copy, real clicks).
- `scripts/t3-chat-check.mjs` has 4 new steps with real clicks on the reply of a real agent: 62 of 62.
- `scripts/parts-check.mjs` and `scripts/ask-check.mjs` with the real T3 Code: 39 of 39 and 34 of 34. The other six screen checks pass. 461 unit tests pass.

## Limits

- The two right-click items are found by their English words, so T3 Code in another language opens its own browser there. A plain click works in each language.
- A page that an agent shows inside the chat can open a web page without a click. An agent has full access anyway. No other kind of address goes out.

## Next step

Install 0.12.1 when the user agrees and no agent works in the app (`project-release`).
