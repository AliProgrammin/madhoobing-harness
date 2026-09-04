# ORBIT-7 C004: local CLI transcript - an admin registers a webhook and receives signed deliveries

Local run on http://localhost:3200: a production build with `NEXT_PUBLIC_APP_URL` and
`BETTER_AUTH_URL` set to that origin, `PORT=3200 npm run start`, plus the pg-boss worker
(`npm run import-worker`) against the local orbit database. A small receiver
(`receiver.mjs`, a `node:http` server on port 3999) logs each POST and verifies
`X-Orbit-Signature` with the secret from `webhook.create`.

The acting user is admin@orbit.local, ADMIN of the MAIN workspace, through a PAT pinned to
MAIN with the scopes admin, issues:read and issues:write. The CLI is `node cli/bin/orbit.mjs`
with `ORBIT_URL` and `ORBIT_TOKEN` in the environment.

Reminder: the seeded admin account can carry 2FA. A PAT skips it, so mint one with
`createToken` from `lib/api-tokens.ts` for a run like this. The secret below is redacted.

## 1. Who is acting, and the action's fields

```bash
$ orbit whoami
{
  "user": {
    "id": "db6b728b-d6f9-46d1-9653-c1487bc18b22",
    "name": "Admin",
    "email": "admin@orbit.local",
    "platformRole": "admin"
  },
  "surface": "http",
  "currentWorkspace": {
    "id": "cmtm2gqqe0000lv0ap8xwt1j6",
    "key": "MAIN",
    "name": "Acme Inc.",
    "role": "ADMIN"
  },
  ...
}

$ orbit describe webhook.create
webhook.create — Create webhook

Register a webhook for the caller's current workspace. Orbit then POSTs each subscribed issue event (issue.created, issue.updated, issue.commented, issue.moved) to the url as JSON, signed with an X-Orbit-Signature header (sha256= plus the hex HMAC-SHA-256 of the body with the secret), retried three times with backoff. Returns the secret once; it is never shown again. Requires workspace admin.

scopes: admin
read-only: no

Fields:
  --url <string>  [required]
      Absolute http or https URL that receives the POSTs, e.g. https://agent.example.com/orbit.
  --events <array>  [required]
      Events to deliver, at least one of: issue.created, issue.updated, issue.commented, issue.moved.

$ orbit webhook.create --url http://127.0.0.1:3999/hook --events issue.created,issue.moved
{
  "id": "cmtm2ojeo0005lv3vbzgils2v",
  "url": "http://127.0.0.1:3999/hook",
  "events": [
    "issue.created",
    "issue.moved"
  ],
  "secret": "c6b1d9...<redacted, 64 hex chars>"
}
```

The secret is returned by `webhook.create` once. `webhook.list` never shows it.

## 2. Create an issue, then move it: one signed delivery each

```bash
$ orbit issue.create --project-key ENG --title "Webhook demo (ORBIT-7)"
{
  "id": "cmtm2owhq000blv3viqd6wqpj",
  "key": "ENG-9",
  "title": "Webhook demo (ORBIT-7)",
  "type": "TASK",
  "status": "BACKLOG",
  ...
}

# receiver log after issue.create
[receiver] POST /hook event=issue.created delivery=22e788dd-ae86-4ba4-b951-78038c29d779 signature=VALID
[receiver] issue=ENG-9 title="Webhook demo (ORBIT-7)" actor=admin@orbit.local changed={}

$ orbit issue.move --key ENG-9 --status IN_PROGRESS
  "key": "ENG-9",
  "status": "IN_PROGRESS",

# receiver log after issue.move
[receiver] POST /hook event=issue.moved delivery=c4f4eee2-24c3-486b-b412-9a65994eba17 signature=VALID
[receiver] issue=ENG-9 title="Webhook demo (ORBIT-7)" actor=admin@orbit.local changed={"from":"BACKLOG","to":"IN_PROGRESS"}

$ orbit webhook.list
[
  {
    "id": "cmtm2ojeo0005lv3vbzgils2v",
    "url": "http://127.0.0.1:3999/hook",
    "events": [
      "issue.created",
      "issue.moved"
    ],
    "active": true,
    "lastDeliveryAt": "2026-09-03T22:04:38.364Z",
    "lastDeliveryStatus": 200,
    "lastDeliveryOk": true,
    "lastDeliveryError": null,
    "createdAt": "2026-09-03T22:04:17.857Z",
    "createdBy": "Admin"
  }
]

$ orbit webhook.delete --id cmtm2ojeo0005lv3vbzgils2v
{
  "ok": true
}

$ orbit webhook.list   (after delete)
[]
```

Both POSTs arrived at the receiver through the worker, each with a valid HMAC signature,
the event name, the issue key, the actor and the changed fields. `webhook.list` shows the last
delivery as HTTP 200 and ok. `webhook.delete` removes the row.

## Worker log

```
[INFO] pg-boss started (import.queue)
[INFO] Listening for import jobs and webhook deliveries… (import-worker)
```
