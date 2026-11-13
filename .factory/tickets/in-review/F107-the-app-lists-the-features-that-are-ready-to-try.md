---
id: F107
title: The app lists the features that are ready to try
milestone: M22
blocked-by: []
waiting-on:
owner: agent
touches: [madhoobing-harness-ui/src]
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

The user sees in the app which features became ready to try, newest first, and opens one with a click.

## Done when

- [ ] A project whose `.factory/state/ready.json` has dated entries shows a row "Ready to try: <feature>" for each entry that the user did not mark as seen
- [ ] A row with a url has an Open button that shows the url in the browser panel; each row has a Seen button that removes it for this user
- [ ] An entry with no date shows no row
- [ ] The rows follow the file with no manual refresh

## Notes

Contract of the file (F106): a JSON array of `{ "feature": "Lunch vote (F001)", "getTo": "open https://... , sign in", "url": "https://..." or null, "at": "2026-11-13T18:00:00.000Z" or null }`.

## Commits

- 9651108 F107 Show features that are ready to try in Needs you
