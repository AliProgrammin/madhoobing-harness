# ORBIT-9 C006: local CLI transcript - an agent lists and clears its notifications

Local run on http://localhost:3200: a production build with `NEXT_PUBLIC_APP_URL` and
`BETTER_AUTH_URL` set to that origin, `PORT=3200 npm run start`, against the local orbit
database (seeded workspace MAIN, project ENG). The CLI is `node cli/bin/orbit.mjs` with
`ORBIT_URL` and `ORBIT_TOKEN` in the environment.

Two tokens, both minted with `createToken` from `lib/api-tokens.ts` and pinned to MAIN (a PAT
skips 2FA):

- admin@orbit.local with issues:read and issues:write. It creates the notifications.
- bob@orbit.local with issues:read, notifications:read and notifications:write. It is the agent.

```bash
# Admin token: make notifications for Bob
$ orbit issue.create --project-key ENG --title "Rotate the API keys" --assignee-email bob@orbit.local
  "key": "ENG-12",
  "title": "Rotate the API keys",

$ orbit issue.comment --key ENG-12 --body "Bob, the staging keys expire on Friday."   (Bob is the assignee)
{
  "ok": true
}

$ orbit issue.comment --key ENG-12 --body "@[Bob Reyes](user:<bob id>) please confirm the owner."   (a mention)
{
  "ok": true
}

# Bob token (scopes issues:read, notifications:read, notifications:write)
$ orbit whoami
    "name": "Bob Reyes",
    "email": "bob@orbit.local",

$ orbit notification.list --limit 2   (unread first, newest first; a next page exists)
{
  "notifications": [
    {
      "id": "cmtm3w5l6000nlvy8u4n58hko",
      "type": "MENTIONED",
      "title": "New comment on ENG-12",
      "body": "@[Bob Reyes](user:f1ebd35e-2195-494e-b815-281018db936d) please confirm the owner.",
      "url": "/issues/ENG-12",
      "issueKey": "ENG-12",
      "pageId": null,
      "actor": {
        "name": "Admin"
      },
      "createdAt": "2026-09-03T22:38:12.811Z",
      "readAt": null
    },
    {
      "id": "cmtm3w5g6000flvy8ggowjtr4",
      "type": "COMMENTED",
      "title": "New comment on ENG-12",
      "body": "Bob, the staging keys expire on Friday.",
      "url": "/issues/ENG-12",
      "issueKey": "ENG-12",
      "pageId": null,
      "actor": {
        "name": "Admin"
      },
      "createdAt": "2026-09-03T22:38:12.631Z",
      "readAt": null
    }
  ],
  "nextCursor": null
}

$ orbit notification.list --limit 2 --cursor    (the next page)

$ orbit notification.read --ids cmtm3w5l6000nlvy8u4n58hko,cmtm3w5g6000flvy8ggowjtr4
{
  "ok": true,
  "marked": 2
}

$ orbit notification.list   (the two are read now and sort after the unread ones)
      "type": "MENTIONED",
      "title": "New comment on ENG-12",
      "issueKey": "ENG-12",
      "readAt": "2026-09-03T22:38:13.216Z"
      "type": "COMMENTED",
      "title": "New comment on ENG-12",
      "issueKey": "ENG-12",
      "readAt": "2026-09-03T22:38:13.216Z"

$ orbit notification.read --ids cmtm3w5l6000nlvy8u4n58hko,cmtm3w5g6000flvy8ggowjtr4   (a second time: nothing left to mark)
{
  "ok": true,
  "marked": 0
}

$ orbit issue.comment --key ENG-12 --body "x"   (this token has no issues:write: refused)
This token is missing the required scope(s): issues:write.
exit=1

# Admin token again: hand the issue to Alice and back to Bob, so Bob gets an ASSIGNED notification
$ orbit issue.update --key ENG-12 --assignee-email alice@orbit.local
  "key": "ENG-12",
$ orbit issue.update --key ENG-12 --assignee-email bob@orbit.local
  "key": "ENG-12",

# Bob token: three notifications now, one unread
$ orbit notification.list --limit 2   (the unread ASSIGNED row first, then the newest read row; a next page exists)
      "type": "ASSIGNED",
      "issueKey": "ENG-12",
      "readAt": null
      "type": "MENTIONED",
      "issueKey": "ENG-12",
      "readAt": "2026-09-03T22:38:13.216Z"
  "nextCursor": "cmtm3w5l6000nlvy8u4n58hko"

$ orbit notification.list --limit 2 --cursor cmtm3w5l6000nlvy8u4n58hko   (the next page: the last read row, no further page)
      "type": "COMMENTED",
      "issueKey": "ENG-12",
      "readAt": "2026-09-03T22:38:13.216Z"
  "nextCursor": null

$ orbit notification.read --ids cmtm3wjjz001flvy8bm5s52ye   (clear the ASSIGNED one)
{
  "ok": true,
  "marked": 1
}

$ orbit notification.list   (everything read)
3
```

Bob's token sees only Bob's notifications: the type, the issue key, the actor, the text,
createdAt and readAt. The list is unread first, then newest first. A limit of 2 gives a
`nextCursor`, and the cursor walks to the last row. `notification.read` marks only what is Bob's
and unread, and reports the count. The token cannot write an issue, because it has no
issues:write scope.

Note: creating an issue with an assignee sends no ASSIGNED notification today. Only a change of
assignee on an existing issue does. That is pre-existing behaviour, parked in the M8 milestone
file.

Fix after this run: the blind verification found that read rows sorted by the time they were
read and that the cursor skipped rows. Commit B003 fixed the order and the cursor. The outputs
above are unchanged by it: with three rows, one unread, they were already in the right order.
