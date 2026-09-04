# ORBIT-10 C007: local CLI transcript - a labelled comment, and how it renders

Local run on http://localhost:3200: a production build with `NEXT_PUBLIC_APP_URL` and
`BETTER_AUTH_URL` set to that origin, `PORT=3200 npm run start`, against the local orbit
database (seeded workspace MAIN, project ENG). The CLI is `node cli/bin/orbit.mjs` with
`ORBIT_URL` and `ORBIT_TOKEN` in the environment.

Two tokens for the same person, bob@orbit.local, both minted with `createToken` from
`lib/api-tokens.ts`, pinned to MAIN with issues:read and issues:write (a PAT skips 2FA):

- one with the agent name "Release bot",
- one with no agent name.

```bash
# Labelled token: Bob, agent name "Release bot"
$ orbit whoami
    "name": "Bob Reyes",
    "email": "bob@orbit.local",

$ orbit issue.create --project-key ENG --title "Roll out the new API keys"
  "key": "ENG-13",
  "reporter": {
  "reporterLabel": "Release bot",

$ orbit issue.comment --key ENG-13 --body "Rollout finished on staging. All checks green."
{
  "ok": true
}

# Unlabelled token: the same Bob, no agent name
$ orbit issue.comment --key ENG-13 --body "Thanks, I will check production tomorrow."
{
  "ok": true
}

$ orbit issue.comments --key ENG-13   (authorLabel set on the agent's comment, null on the person's)
[
  {
    "id": "cmtm4nn1f000alvi6fexntern",
    "body": "Rollout finished on staging. All checks green.",
    "authorName": "Bob Reyes",
    "authorLabel": "Release bot",
    "createdAt": "2026-09-03T22:59:35.139Z"
  },
  {
    "id": "cmtm4nn4h000ilvi6axy7ktqm",
    "body": "Thanks, I will check production tomorrow.",
    "authorName": "Bob Reyes",
    "authorLabel": null,
    "createdAt": "2026-09-03T22:59:35.249Z"
  }
]

$ orbit issue.get --key ENG-13   (reporterLabel on the issue the agent created)
  "key": "ENG-13",
    "name": "Bob Reyes",
  "reporterLabel": "Release bot",

$ orbit issue.comment --key ENG-13 --body "x" --author-label "Fake bot"   (the label is not an input)
Unknown field "--author-label". Known fields: --key, --body.

issue.comment — Comment on issue
(the CLI refuses the unknown field before any call)
```

The agent's comment and the issue it created carry the label; the person's comment from the
unlabelled token does not. No action takes the label as input.

## Rendered

`C007-orbit10-labelled-comment.png` shows the issue page signed in as Alice: the comment
"Rollout finished on staging" is by "Release bot" with the agent mark, the next comment is by
"Bob Reyes" without it, and the Created by field shows "Release bot" with the mark.
`C007-orbit10-issue-page-full.png` is the whole page.
