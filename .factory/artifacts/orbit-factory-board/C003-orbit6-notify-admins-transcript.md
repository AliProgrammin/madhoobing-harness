# ORBIT-6 C003: local CLI transcript - an agent notifies the workspace admins

Local run on http://localhost:3200 (production build, `NEXT_PUBLIC_APP_URL` and
`BETTER_AUTH_URL` set to that origin) against the local orbit database.

The acting user is Bob Reyes, a plain MEMBER of the MAIN workspace, through a PAT pinned to
MAIN with `issues:read` and `issues:write`. The CLI is `node cli/bin/orbit.mjs` with
`ORBIT_URL` and `ORBIT_TOKEN` set in the environment.

Reminder: the admin account (admin@orbit.local) has 2FA on. Use a non-2FA member account or a
PAT for a run like this. The PAT was minted with `createToken` from `lib/api-tokens.ts`.

## 1. Who is acting

```bash
$ orbit whoami
  "user": { "name": "Bob Reyes", "email": "bob@orbit.local", "platformRole": "member" },
  "currentWorkspace": { "key": "MAIN", "role": "MEMBER" }
```

## 2. The action is listed and described

```bash
$ orbit actions --category issues | grep notify_admins
    "name": "issue.notify_admins",

$ orbit describe issue.notify_admins
issue.notify_admins - Notify the workspace admins
scopes: issues:write
Fields:
  --key <string>  [required]
  --message <string>  [required]
      What the admins must resolve. Plain text; cannot be empty.
```

## 3. Create a fresh issue, then escalate it

```bash
$ orbit issue.create --project-key ENG --title "Notify admins demo (ORBIT-6)"
{
  "id": "cmtm1ph4v0008lv8p5lcnaiwi",
  "key": "ENG-176",
  "title": "Notify admins demo (ORBIT-6)",
  "type": "TASK",
  "status": "BACKLOG",
  "priority": "MEDIUM",
  "storyPoints": null,
  ...
}

$ orbit issue.notify_admins --key ENG-176 --message "The staging deploy needs an AWS credential for the ENG account. Please grant it."
{
  "ok": true
}

$ orbit issue.comments --key ENG-176
[
  {
    "id": "cmtm1ph90000elv8p8d0zwohx",
    "body": "For the admins: The staging deploy needs an AWS credential for the ENG account. Please grant it.",
    "authorName": "Bob Reyes",
    "createdAt": "2026-09-03T21:37:02.101Z"
  }
]

$ orbit issue.notify_admins --key ENG-176 --message "   "   (empty message is refused)
message: Too small: expected string to have >=1 characters
exit=1
```

The comment is on the issue with the `For the admins:` prefix, attributed to Bob. An empty
message is refused before the server is called.

## 4. The notification reached the admin, and only the admin

Read from the local database with prisma (there is no notifications action on the CLI):

```bash
$ notifications on ENG-176
[
  {
    "type": "COMMENTED",
    "title": "Admin notification on ENG-176",
    "body": "The staging deploy needs an AWS credential for the ENG account. Please grant it.",
    "url": "/issues/ENG-176",
    "readAt": null,
    "createdAt": "2026-09-03T21:37:02.110Z",
    "recipient": {
      "name": "Admin",
      "email": "admin@orbit.local"
    },
    "actor": {
      "name": "Bob Reyes"
    }
  }
]
MAIN members: Alice Ng=MEMBER, Admin=ADMIN, Vic Watts=VIEWER, Bob Reyes=MEMBER, QA CLI Invite=MEMBER, QA Onboard Person=MEMBER
```

MAIN has one ADMIN (Admin) and five non-admin members. Exactly one notification exists for
ENG-176, and its recipient is Admin. No member and no viewer received one. The actor (Bob) is
not an admin, so the self-exclusion is proven by the integration tests in
`server/issues.integration.test.ts` instead.

## 5. The /notifications page sees it

`app/(app)/notifications/page.tsx` renders `listNotifications()` from `server/notifications.ts`.
Run as the admin through `runAsActor`:

```bash
[
  {
    "id": "cmtm1ph99000ilv8pauakdmid",
    "type": "COMMENTED",
    "title": "Admin notification on ENG-176",
    "body": "The staging deploy needs an AWS credential for the ENG account. Please grant it.",
    "url": "/issues/ENG-176",
    "readAt": null,
    "createdAt": "2026-09-03T21:37:02.110Z",
    "actor": {
      "name": "Bob Reyes",
      "image": null
    }
  }
]
```
