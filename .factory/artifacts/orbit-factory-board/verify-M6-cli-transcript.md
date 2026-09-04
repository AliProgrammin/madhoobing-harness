# verify-M6 CLI transcript (ORBIT-7 webhooks)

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
  "workspaces": [
    {
      "id": "cmtm2gqqe0000lv0ap8xwt1j6",
      "key": "MAIN",
      "name": "Acme Inc."
    }
  ]
}

$ orbit actions | grep webhook
    "name": "webhook.create",
    "category": "webhooks",
    "summary": "Register a webhook for the caller's current workspace. Orbit then POSTs each subscribed issue event (issue.created, issue.updated, issue.commented, issue.moved) to the url as JSON, signed with an X-Orbit-Signature header (sha256= plus the hex HMAC-SHA-256 of the body with the secret), retried three times with backoff. Returns the secret once; it is never shown again. Requires workspace admin.",
    "name": "webhook.delete",
    "category": "webhooks",
    "summary": "Remove a webhook of the caller's current workspace by id, as returned by webhook.list. Deliveries to it stop. Requires workspace admin.",
    "name": "webhook.list",
    "category": "webhooks",
    "summary": "List the webhooks of the caller's current workspace with their url, events, whether they are active, who created them and the outcome of the last delivery (time, HTTP status, ok, error). Never returns a secret. Requires workspace admin.",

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

$ orbit webhook.list (before)
[]

$ orbit webhook.create --url http://localhost:4001/hook --events issue.created,issue.updated,issue.commented,issue.moved
{
  "id": "cmtm2rbls000ylv3vxy3gbgeb",
  "url": "http://localhost:4001/hook",
  "events": [
    "issue.created",
    "issue.updated",
    "issue.commented",
    "issue.moved"
  ],
  "secret": "dde303…(redacted)"
}

$ orbit issue.create --project-key ENG --title "verify-M6 webhook probe" --type TASK
{
  "id": "cmtm2rq9r0018lv3v928o19oc",
  "key": "ENG-10",
  "title": "verify-M6 webhook probe",
  "type": "TASK",
  "status": "BACKLOG",
  "priority": "MEDIUM",
  "storyPoints": null,
  "labels": [],
  "dueDate": null,
  "assignee": null,
  "reporter": {
    "id": "db6b728b-d6f9-46d1-9653-c1487bc18b22",
    "name": "Admin",
    "email": "admin@orbit.local"
  },
  "sprint": null,
  "projectKey": "ENG",
  "projectName": "Engineering",
  "createdAt": "2026-09-03T22:06:46.720Z",
  "updatedAt": "2026-09-03T22:06:46.720Z",
  "url": "/issues/ENG-10",
  "description": null,
  "commentCount": 0,
  "attachmentCount": 0,
  "links": [],
  "parent": null,
  "children": [],
  "rollup": null
}

$ orbit issue.update --key ENG-10 --priority HIGH --title "verify-M6 webhook probe (updated)"
{
  "id": "cmtm2rq9r0018lv3v928o19oc",
  "key": "ENG-10",
  "title": "verify-M6 webhook probe (updated)",
  "type": "TASK",
  "status": "BACKLOG",
  "priority": "HIGH",
  "storyPoints": null,
  "labels": [],
  "dueDate": null,
  "assignee": null,
  "reporter": {
    "id": "db6b728b-d6f9-46d1-9653-c1487bc18b22",
    "name": "Admin",
    "email": "admin@orbit.local"
  },
  "sprint": null,
  "projectKey": "ENG",
  "projectName": "Engineering",
  "createdAt": "2026-09-03T22:06:46.720Z",
  "updatedAt": "2026-09-03T22:06:46.869Z",
  "url": "/issues/ENG-10",
  "description": null,
  "commentCount": 0,
  "attachmentCount": 0,
  "links": [],
  "parent": null,
  "children": [],
  "rollup": null
}

$ orbit issue.comment --key ENG-10 --body "hello from verify-M6"
{
  "ok": true
}

$ orbit issue.move --key ENG-10 --status IN_PROGRESS
{
  "id": "cmtm2rq9r0018lv3v928o19oc",
  "key": "ENG-10",
  "title": "verify-M6 webhook probe (updated)",
  "type": "TASK",
  "status": "IN_PROGRESS",
  "priority": "HIGH",
  "storyPoints": null,
  "labels": [],
  "dueDate": null,
  "assignee": null,
  "reporter": {
    "id": "db6b728b-d6f9-46d1-9653-c1487bc18b22",
    "name": "Admin",
    "email": "admin@orbit.local"
  },
  "sprint": null,
  "projectKey": "ENG",
  "projectName": "Engineering",
  "createdAt": "2026-09-03T22:06:46.720Z",
  "updatedAt": "2026-09-03T22:06:47.084Z",
  "url": "/issues/ENG-10",
  "description": null,
  "commentCount": 1,
  "attachmentCount": 0,
  "links": [],
  "parent": null,
  "children": [],
  "rollup": null
}

(waiting 8s for the worker)

$ cat receiver.log  (receiver on :4001, sigOk computed locally with the secret)
{"t":"2026-09-03T22:06:48.491Z","path":"/hook","method":"POST","event":"issue.created","delivery":"98a4a3af-bfc4-4652-975c-fb9757eae5e3","contentType":"application/json","sigPrefix":"sha256=85f04097...","sigOk":"VALID","body":{"event":"issue.created","deliveryId":"98a4a3af-bfc4-4652-975c-fb9757eae5e3","occurredAt":"2026-09-03T22:06:46.724Z","workspace":{"id":"cmtm2gqqe0000lv0ap8xwt1j6","key":"MAIN"},"issue":{"id":"cmtm2rq9r0018lv3v928o19oc","key":"ENG-10","title":"verify-M6 webhook probe","status":"BACKLOG","type":"TASK"},"actor":{"id":"db6b728b-d6f9-46d1-9653-c1487bc18b22","name":"Admin","email":"admin@orbit.local"},"changed":{}}}
{"t":"2026-09-03T22:06:50.470Z","path":"/hook","method":"POST","event":"issue.updated","delivery":"52978e4b-2b80-4ef9-90ea-15ea7c36533b","contentType":"application/json","sigPrefix":"sha256=ba4eaaa2...","sigOk":"VALID","body":{"event":"issue.updated","deliveryId":"52978e4b-2b80-4ef9-90ea-15ea7c36533b","occurredAt":"2026-09-03T22:06:46.874Z","workspace":{"id":"cmtm2gqqe0000lv0ap8xwt1j6","key":"MAIN"},"issue":{"id":"cmtm2rq9r0018lv3v928o19oc","key":"ENG-10","title":"verify-M6 webhook probe (updated)","status":"BACKLOG","type":"TASK"},"actor":{"id":"db6b728b-d6f9-46d1-9653-c1487bc18b22","name":"Admin","email":"admin@orbit.local"},"changed":{"title":{"from":"verify-M6 webhook probe","to":"verify-M6 webhook probe (updated)"},"priority":{"from":"MEDIUM","to":"HIGH"}}}}
{"t":"2026-09-03T22:06:52.484Z","path":"/hook","method":"POST","event":"issue.commented","delivery":"9516774d-e9cc-43d8-9f68-1ef3ff5b38e4","contentType":"application/json","sigPrefix":"sha256=82e0faec...","sigOk":"VALID","body":{"event":"issue.commented","deliveryId":"9516774d-e9cc-43d8-9f68-1ef3ff5b38e4","occurredAt":"2026-09-03T22:06:46.986Z","workspace":{"id":"cmtm2gqqe0000lv0ap8xwt1j6","key":"MAIN"},"issue":{"id":"cmtm2rq9r0018lv3v928o19oc","key":"ENG-10","title":"verify-M6 webhook probe (updated)","status":"BACKLOG","type":"TASK"},"actor":{"id":"db6b728b-d6f9-46d1-9653-c1487bc18b22","name":"Admin","email":"admin@orbit.local"},"changed":{"commentId":"cmtm2rqgt001ilv3vn09dbzay","body":"hello from verify-M6"}}}
{"t":"2026-09-03T22:06:54.478Z","path":"/hook","method":"POST","event":"issue.moved","delivery":"257a1ab4-0f8f-4d3c-b89d-57de95517854","contentType":"application/json","sigPrefix":"sha256=7e5d9ce0...","sigOk":"VALID","body":{"event":"issue.moved","deliveryId":"257a1ab4-0f8f-4d3c-b89d-57de95517854","occurredAt":"2026-09-03T22:06:47.086Z","workspace":{"id":"cmtm2gqqe0000lv0ap8xwt1j6","key":"MAIN"},"issue":{"id":"cmtm2rq9r0018lv3v928o19oc","key":"ENG-10","title":"verify-M6 webhook probe (updated)","status":"IN_PROGRESS","type":"TASK"},"actor":{"id":"db6b728b-d6f9-46d1-9653-c1487bc18b22","name":"Admin","email":"admin@orbit.local"},"changed":{"from":"BACKLOG","to":"IN_PROGRESS"}}}

$ orbit webhook.list (after deliveries)
[
  {
    "id": "cmtm2rbls000ylv3vxy3gbgeb",
    "url": "http://localhost:4001/hook",
    "events": [
      "issue.created",
      "issue.updated",
      "issue.commented",
      "issue.moved"
    ],
    "active": true,
    "lastDeliveryAt": "2026-09-03T22:06:54.479Z",
    "lastDeliveryStatus": 200,
    "lastDeliveryOk": true,
    "lastDeliveryError": null,
    "createdAt": "2026-09-03T22:06:27.713Z",
    "createdBy": "Admin"
  }
]

## Failing endpoint (HTTP 500), retried and recorded
$ orbit webhook.create --url http://localhost:4001/fail --events issue.moved
{
  "id": "cmtm2saf7001wlv3v3dxvvvqh",
  "url": "http://localhost:4001/fail",
  "events": [
    "issue.moved"
  ],
  "secret": "ab0b94…(redacted)"
}

$ orbit issue.move --key ENG-10 --status IN_REVIEW
{ "ok": true } (output trimmed)

(waiting 55s: 1 attempt + retries at 2s, 8s, 32s)

$ cat receiver.log  (time, path, event, delivery id only)
2026-09-03T22:07:14.497Z /hook issue.moved c21741e4-309a-49a9-a26d-079e21c7c05e sig:VALID
2026-09-03T22:07:16.496Z /fail issue.moved 17f5a09c-3290-47d1-8c40-04e497b74063 sig:(other secret)
2026-09-03T22:07:18.506Z /fail issue.moved 17f5a09c-3290-47d1-8c40-04e497b74063 sig:(other secret)
2026-09-03T22:07:26.522Z /fail issue.moved 17f5a09c-3290-47d1-8c40-04e497b74063 sig:(other secret)
2026-09-03T22:07:58.532Z /fail issue.moved 17f5a09c-3290-47d1-8c40-04e497b74063 sig:(other secret)

$ orbit webhook.list
[
  {
    "id": "cmtm2rbls000ylv3vxy3gbgeb",
    "url": "http://localhost:4001/hook",
    "events": [
      "issue.created",
      "issue.updated",
      "issue.commented",
      "issue.moved"
    ],
    "active": true,
    "lastDeliveryAt": "2026-09-03T22:07:14.498Z",
    "lastDeliveryStatus": 200,
    "lastDeliveryOk": true,
    "lastDeliveryError": null,
    "createdAt": "2026-09-03T22:06:27.713Z",
    "createdBy": "Admin"
  },
  {
    "id": "cmtm2saf7001wlv3v3dxvvvqh",
    "url": "http://localhost:4001/fail",
    "events": [
      "issue.moved"
    ],
    "active": true,
    "lastDeliveryAt": "2026-09-03T22:07:58.533Z",
    "lastDeliveryStatus": 500,
    "lastDeliveryOk": false,
    "lastDeliveryError": "HTTP 500",
    "createdAt": "2026-09-03T22:07:12.835Z",
    "createdBy": "Admin"
  }
]

## A plain MEMBER (bob@orbit.local, PAT with scopes admin,issues:read,issues:write pinned to MAIN) is denied
$ orbit whoami | currentWorkspace
{"email":"bob@orbit.local","currentWorkspace":{"id":"cmtm2gqqe0000lv0ap8xwt1j6","key":"MAIN","name":"Acme Inc.","role":"MEMBER"}}
$ orbit webhook.list
Workspace admin permission required.
exit=1
$ orbit webhook.create --url http://localhost:4001/bob --events issue.created
Workspace admin permission required.
exit=1
$ orbit webhook.delete --id cmtm2rbls000ylv3vxy3gbgeb
Workspace admin permission required.
exit=1

$ curl POST /api/v1/actions/webhook.list (bob)
{"error":"Workspace admin permission required.","code":"denied"}
HTTP 403

## An admin of another workspace (alice@orbit.local, ADMIN of DESIGN, PAT pinned to DESIGN) cannot see or delete MAIN webhooks
$ orbit whoami | currentWorkspace
{"email":"alice@orbit.local","currentWorkspace":{"id":"cmtm2gqql0006lv0ajxe03twk","key":"DESIGN","name":"Design Team","role":"ADMIN"}}
$ orbit webhook.list   (MAIN has 2 webhooks; DESIGN has none)
[]
$ orbit webhook.delete --id cmtm2rbls000ylv3vxy3gbgeb   (a MAIN webhook)
Webhook not found.
exit=1

## URL validation probe (admin): a link-local / metadata address is accepted
$ orbit webhook.create --url http://169.254.169.254/latest/meta-data --events issue.created
{
  "id": "cmtm2uvyw002plv3ver2fa70j",
  "url": "http://169.254.169.254/latest/meta-data",
  "events": [
    "issue.created"
  ],
  "secret": "922b9a…(redacted)"
}
$ orbit webhook.create --url ftp://x/y --events issue.created
[
  {
    "code": "custom",
    "path": [
      "url"
    ],
    "message": "Webhook URL must use http or https."
  }
]
exit=1
$ orbit webhook.create --url http://localhost:4001/x --events issue.deleted
events.0: Invalid option: expected one of "issue.created"|"issue.updated"|"issue.commented"|"issue.moved"
exit=1

## Rows in the webhook table (direct DB read, secret redacted)
{"id":"cmtm2rbls000ylv3vxy3gbgeb","workspace":"MAIN","url":"http://localhost:4001/hook","secret":"dde303…(64 chars)","events":["issue.created","issue.updated","issue.commented","issue.moved"],"active":true,"createdBy":"admin@orbit.local","lastDeliveryAt":"2026-09-03T22:07:14.498Z","lastDeliveryStatus":200,"lastDeliveryOk":true,"lastDeliveryError":null}
{"id":"cmtm2saf7001wlv3v3dxvvvqh","workspace":"MAIN","url":"http://localhost:4001/fail","secret":"ab0b94…(64 chars)","events":["issue.moved"],"active":true,"createdBy":"admin@orbit.local","lastDeliveryAt":"2026-09-03T22:07:58.533Z","lastDeliveryStatus":500,"lastDeliveryOk":false,"lastDeliveryError":"HTTP 500"}
{"id":"cmtm2uvyw002plv3ver2fa70j","workspace":"MAIN","url":"http://169.254.169.254/latest/meta-data","secret":"922b9a…(64 chars)","events":["issue.created"],"active":true,"createdBy":"admin@orbit.local","lastDeliveryAt":null,"lastDeliveryStatus":null,"lastDeliveryOk":null,"lastDeliveryError":null}

## Cleanup (admin): delete the three webhooks and the probe issue
$ orbit webhook.delete --id cmtm2rbls000ylv3vxy3gbgeb
{
  "ok": true
}
$ orbit webhook.delete --id cmtm2saf7001wlv3v3dxvvvqh
{
  "ok": true
}
$ orbit webhook.delete --id cmtm2uvyw002plv3ver2fa70j
{
  "ok": true
}
$ orbit webhook.list
[]
$ orbit issue.delete --key ENG-10
{
  "ok": true
}
