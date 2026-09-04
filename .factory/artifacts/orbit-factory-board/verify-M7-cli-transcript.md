# verify-M7 CLI transcript (blind verification, ORBIT-8)

Server: http://localhost:3200 (production build of branch orbit-8-project-token).
CLI: `ORBIT_URL=http://localhost:3200 ORBIT_TOKEN=$(cat <file>) node cli/bin/orbit.mjs ...`.
Tokens: `eng` = bob@orbit.local, MEMBER, pinned to project ENG (issues:read/write, projects:read, pages:read).
`wide` = bob@orbit.local, pinned to ENG, every scope incl. admin (minted with createToken for this run, deleted after).
`ws` = admin@orbit.local, pinned to workspace MAIN, no project.

## eng token, own project (accepted)
issue.get --key ENG-1                       -> exit 0, key ENG-1
issue.list                                  -> exit 0, keys ENG-1..ENG-9 only, no OPS
issue.list --project-key ENG --limit 1      -> exit 0
project.get --key ENG                       -> exit 0
project.list                                -> exit 0, count 1 (ENG)
issue.create --project-key ENG --title ...  -> exit 0, ENG-11 (deleted after)
issue.update --key ENG-2 --priority LOW     -> exit 0 (restored to MEDIUM after)
issue.comment --key ENG-2 --body ...        -> exit 0 {"ok":true}
issue.comments --key ENG-2                  -> exit 0

## eng token, other project / pages / workspace (refused: "This token is scoped to one project.")
issue.get --key OPS-1                       -> exit 1
issue.list --project-key OPS                -> exit 1
project.get --key OPS                       -> exit 1
epic.list --project-key OPS                 -> exit 1
issue.create --project-key OPS ...          -> exit 1
issue.update --key OPS-1 --priority LOW     -> exit 1
issue.comment --key OPS-1 ...               -> exit 1
issue.activity --key OPS-1                  -> exit 1
space.list                                  -> exit 1
page.list                                   -> exit 1
search.query / mention.search               -> "missing the required scope(s): search:read" (scope check first)

## wide token (all scopes incl. admin, pinned to ENG)
search.query --query dashboard              -> exit 0, hits: ENG-2 only
search.query --query a                      -> exit 0, hits: [] (no page hits)
mention.search --query o                    -> users (4) + ENG issues only, no pages
mention.search --query OPS                  -> targets: []
sprint.list --project-key ENG               -> exit 0 (Sprint 1)
sprint.list --project-key OPS               -> exit 1 scoped
sprint.create --project-key OPS ...         -> exit 1 scoped
sprint.board --sprint-id <ENG Sprint 1>     -> exit 0
attachment.list --issue-key ENG-2           -> exit 0 []
attachment.list --issue-key OPS-1           -> exit 1 scoped
attachment.list --page-id <DOCS page>       -> exit 1 scoped
page.get / page.history / page.issues / page.comment / page.create / page.list --space-key DOCS -> exit 1 scoped
diagram.create / diagram.update on page     -> exit 1 scoped
space.list / space.create --key VMSEVEN     -> exit 1 scoped
issue.link ENG-2 -> OPS-1 (both directions) -> exit 1 scoped
issue.link ENG-2 -> ENG-3                   -> exit 0 (unlinked after)
issue.link_doc --issue-key ENG-2 --page-id / --space-key DOCS -> exit 1 scoped
issue.docs --issue-key ENG-2                -> exit 0 links: []
issue.move --key OPS-1 --status DONE        -> exit 1 scoped
issue.set_parent --key ENG-3 --parent-key OPS-1 -> exit 1 scoped
issue.comments --key OPS-1                  -> exit 1 scoped
user.list / user.invite / workspace.members / workspace.add_member -> exit 1 scoped
project.create --key VMSEV                  -> exit 1 scoped
project.update --key OPS --name hacked      -> exit 1 scoped
project.update --key ENG --description (same value) -> exit 0
portfolio.list                              -> exit 1 scoped
app.navigate --path /projects/OPS/board     -> exit 0 (returns a URL string only; no data)

## ws token (workspace-wide)
issue.get --key ENG-1                       -> exit 0
issue.get --key OPS-1                       -> exit 0
issue.list                                  -> 9 ENG + 1 OPS

## link leak probe
ws:  issue.link --source-key ENG-3 --target-key OPS-1 --type RELATES_TO -> exit 0
eng: issue.get --key ENG-3 -> exit 0, links[0] = {otherKey:"OPS-1", otherTitle:"Rotate the pager", otherStatus:"BACKLOG"}
eng: issue.activity --key ENG-3 -> "now relates to OPS-1"
ws:  issue.unlink --link-id ... -> {"ok":true} (cleaned up)

## HTTP surface (eng token)
POST /api/v1/actions/issue.get {"key":"OPS-1"} -> HTTP 403 {"error":"This token is scoped to one project.","code":"denied"}
POST /api/v1/actions/issue.get {"key":"ENG-1"} -> HTTP 200 data.key ENG-1
POST /api/v1/actions/page.list {}              -> HTTP 403 code denied
POST /api/v1/actions/user.list {}              -> HTTP 403 code forbidden_scope (scope check first)

## MCP surface (eng token)
tools/call issue.get OPS-1 -> {"isError":true,"content":[{"type":"text","text":"This token is scoped to one project."}]}
tools/call issue.get ENG-1 -> content with key ENG-1
