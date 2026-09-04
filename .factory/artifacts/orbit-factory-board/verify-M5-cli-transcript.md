# verify-M5 CLI transcript (Bob Reyes, MEMBER of MAIN, via PAT)

$ orbit whoami
{
  "user": {
    "id": "b25a030f-d729-4c4b-be51-f78cae3b2635",
    "name": "Bob Reyes",
    "email": "bob@orbit.local",
    "platformRole": "member"
  },
  "surface": "http",
  "currentWorkspace": {
    "id": "84480ea6-ec96-46e6-8971-9acf36e72c84",
    "key": "MAIN",
    "name": "Main Workspace",
    "role": "MEMBER"
  },
  "workspaces": [
    {
      "id": "84480ea6-ec96-46e6-8971-9acf36e72c84",
      "key": "MAIN",
      "name": "Main Workspace"
    }
  ]
}

$ orbit issue.create --projectKey ENG --title "verify-M5: staging deploy blocked on AWS credential" --type TASK
{
  "id": "cmtm1sore000ulv8p618nz9nb",
  "key": "ENG-177",
  "title": "verify-M5: staging deploy blocked on AWS credential",
  "type": "TASK",
  "status": "BACKLOG",
  "priority": "MEDIUM",
  "storyPoints": null,
  "labels": [],
  "dueDate": null,
  "assignee": null,
  "reporter": {
    "id": "b25a030f-d729-4c4b-be51-f78cae3b2635",
    "name": "Bob Reyes",
    "email": "bob@orbit.local"
  },
  "sprint": null,
  "projectKey": "ENG",
  "projectName": "Engineering",
  "createdAt": "2026-09-03T21:39:31.803Z",
  "updatedAt": "2026-09-03T21:39:31.803Z",
  "url": "/issues/ENG-177",
  "description": null,
  "commentCount": 0,
  "attachmentCount": 0,
  "links": [],
  "parent": null,
  "children": [],
  "rollup": null
}

$ orbit issue.notify_admins --key ENG-177 --message "The staging deploy needs an AWS credential for the ENG account. Please grant it."
{
  "ok": true
}
exit=0

$ orbit issue.comments --key ENG-177
[
  {
    "id": "cmtm1swtv0010lv8pifljrt7p",
    "body": "For the admins: The staging deploy needs an AWS credential for the ENG account. Please grant it.",
    "authorName": "Bob Reyes",
    "createdAt": "2026-09-03T21:39:42.260Z"
  }
]

$ orbit issue.notify_admins --key ENG-177 --message "   "   (empty message)
message: Too small: expected string to have >=1 characters
exit=1

$ orbit issue.notify_admins --key QAD-1 --message "outsider"   (QAD is in workspace BEYON; Bob is not a member)
You do not have permission to make changes in this workspace.
exit=1

$ curl -X POST /api/v1/actions/issue.notify_admins  {"key":"eng-177","message":"HTTP surface check: spend cap reached on the sandbox account"}
{"data":{"ok":true}}
http=200

$ curl POST with no token
{"error":"Missing Authorization: Bearer <token> header."}
http=401

## Extra actors (tokens minted for verification)

$ [qa-upper, MEMBER of BEYON which has two admins: admin@ and alice@] orbit issue.notify_admins --key QAD-1 --message "verify-M5 two-admin fan-out: sandbox spend cap hit"
{
  "ok": true
}
exit=0

$ [viewer@, VIEWER of MAIN] orbit issue.notify_admins --key ENG-177 --message "viewer try"
You do not have permission to make changes in this workspace.
exit=1

$ [bob, token scoped issues:read only] orbit issue.notify_admins --key ENG-177 --message "read-only scope try"
This token is missing the required scope(s): issues:write.
exit=1

$ [admin@, the only ADMIN of MAIN] orbit issue.notify_admins --key ENG-177 --message "verify-M5 admin self-call: who gets told?"
{
  "ok": true
}
exit=0
comment: admin@orbit.local "For the admins: verify-M5 admin self-call: who gets told?"
notifications for the admin self-call comment: 0 []
