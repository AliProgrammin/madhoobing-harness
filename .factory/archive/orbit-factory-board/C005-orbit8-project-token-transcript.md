# ORBIT-8 C005: local CLI transcript - a project token accepted on its project, refused on another

Local run on http://localhost:3200: a production build with `NEXT_PUBLIC_APP_URL` and
`BETTER_AUTH_URL` set to that origin, `PORT=3200 npm run start`, against the local orbit
database (seeded: workspace MAIN with project ENG). The CLI is `node cli/bin/orbit.mjs` with
`ORBIT_URL` and `ORBIT_TOKEN` in the environment.

Two tokens, both minted with `createToken` from `lib/api-tokens.ts` (a PAT skips 2FA):

- A workspace token for admin@orbit.local pinned to MAIN (scopes admin, projects:write,
  issues:read, issues:write). It creates the second project.
- A project token for bob@orbit.local, a plain MEMBER of MAIN, pinned to project ENG
  (scopes issues:read, issues:write, projects:read, pages:read). Minting it pinned the
  workspace to MAIN by itself.

```bash
# Workspace token (admin, pinned to MAIN): a second project and an issue in it
$ orbit project.create --key OPS --name "Operations"
{
  "id": "cmtm3be1q0003lvjwxb4y7l4j",
  "key": "OPS",
  "name": "Operations",
  "description": null,
  "repoUrl": null,
  ...

$ orbit issue.create --project-key OPS --title "Rotate the pager"
  "key": "OPS-1",
  "title": "Rotate the pager",

# Project token (Bob, MEMBER of MAIN, pinned to project ENG)
$ orbit whoami
{
  "user": {
    "id": "f1ebd35e-2195-494e-b815-281018db936d",
    "name": "Bob Reyes",
    "email": "bob@orbit.local",
    "platformRole": "member"
  },
  "surface": "http",
  "currentWorkspace": {
    "id": "cmtm2gqqe0000lv0ap8xwt1j6",
    "key": "MAIN",
    "name": "Acme Inc.",
    "role": "MEMBER"
  },
  ...

$ orbit issue.get --key ENG-1   (own project: accepted)
  "key": "ENG-1",
  "title": "Set up authentication",
  "status": "DONE",

$ orbit issue.comment --key ENG-1 --body "Project token here"   (own project: accepted)
{
  "ok": true
}

$ orbit issue.list   (no project key: only ENG issues come back)
      "key": "ENG-1",
      "key": "ENG-2",
      "key": "ENG-3",
      "key": "ENG-4",
      "key": "ENG-5",
      "key": "ENG-6",
      "key": "ENG-7",
      "key": "ENG-8",
      "key": "ENG-9",

$ orbit project.list   (only the pinned project)
      "key": "ENG",

$ orbit issue.get --key OPS-1   (other project: refused)
This token is scoped to one project.
exit=1

$ orbit issue.create --project-key OPS --title "sneaky"   (other project: refused)
This token is scoped to one project.
exit=1

$ orbit issue.list --project-key OPS   (other project: refused)
This token is scoped to one project.
exit=1

$ orbit space.list   (pages and spaces are outside any project: refused)
This token is scoped to one project.
exit=1

$ orbit page.list   (refused)
This token is scoped to one project.
exit=1

$ orbit user.list   (this token has no admin scope, so the scope check refuses it first; a project token that carries the admin scope is refused by the project pin, proven in lib/actions/project-token.integration.test.ts)
This token is missing the required scope(s): admin.
exit=1

$ curl -X POST /api/v1/actions/issue.get on OPS-1 with the project token   (HTTP surface: 403 denied)
{"error":"This token is scoped to one project.","code":"denied"}
HTTP 403

# Workspace token again: both projects reachable
$ orbit issue.get --key ENG-1
  "key": "ENG-1",
$ orbit issue.get --key OPS-1
  "key": "OPS-1",
$ orbit issue.list   (both projects)
   9       "key": "ENG",
   1       "key": "OPS",
```

The project token reads, comments and lists inside ENG. On OPS it is refused with
`This token is scoped to one project.` on the CLI and as HTTP 403 `{"code":"denied"}` on the API.
Spaces, pages and workspace administration refuse it too. The workspace token reaches both
projects.
