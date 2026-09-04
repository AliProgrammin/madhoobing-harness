# ORBIT-5 F014: local CLI transcript — move an issue into/out of both waiting statuses

Local run on http://localhost:3200 (production build) against the local orbit database.
PAT scoped issues:read + issues:write, pinned to the MAIN workspace. Fresh issue ENG-174 in project ENG.

## 1. Move into WAITING_ON_REQUESTER (issue.move)

```bash
$ orbit issue.move --key ENG-174 --status WAITING_ON_REQUESTER
{
  "id": "cmtm0phfq000clvd4ywx0z1z4",
  "key": "ENG-174",
  "title": "WAIT demo (ORBIT-5) v2",
  "type": "TASK",
  "status": "WAITING_ON_REQUESTER",
  ...
}
```

## 2. Verify it persisted (issue.get)

```bash
$ orbit issue.get --key ENG-174
  "status": "WAITING_ON_REQUESTER"
```

## 3. Move into WAITING_ON_ADMIN (issue.move)

```bash
$ orbit issue.move --key ENG-174 --status WAITING_ON_ADMIN
  "key": "ENG-174",
  "status": "WAITING_ON_ADMIN"
```

## 4. Verify it persisted (issue.get)

```bash
$ orbit issue.get --key ENG-174
  "status": "WAITING_ON_ADMIN"
```

## 5. Move back out to DONE (issue.move)

```bash
$ orbit issue.move --key ENG-174 --status DONE
  "status": "DONE"
```

## 6. issue.update also accepts a waiting status and returns to normal work

```bash
$ orbit issue.update --key ENG-174 --status WAITING_ON_REQUESTER
  "status": "WAITING_ON_REQUESTER"

$ orbit issue.update --key ENG-174 --status TODO
  "status": "TODO"
```

Both entry points (`issue.move` and `issue.update`) accept WAITING_ON_REQUESTER and
WAITING_ON_ADMIN, persist them, and allow moving back out into ordinary workflow statuses.

## Board screenshot

`.factory/artifacts/F014-orbit5-board-waiting-columns-full.png` shows the ENG kanban board with
the two columns — Waiting on Requester (holding ENG-174) and Waiting on Admin (holding ENG-175) —
rendered between In Progress and In Review.