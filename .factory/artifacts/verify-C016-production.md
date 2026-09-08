# C016 production verification - phase 1

Observed on 2026-09-08, from 19:22 to 19:24 UTC.

## Verdict

The live Orbit2 trial holds for the public title, logo, screenshot, health, readiness, image digest, and completed ECS rollout. No fault was observed on these surfaces. Full behavior, data, Harness, agent-session continuity, and the signed-in ccw work identity remain unproved. This is a limited phase 1 result, not approval of the full task.

Restoration is outside this phase. The current Orbit2 title is expected. It is not a failure.

Production sign-in URL:

```text
https://d34gensxckzcy7.cloudfront.net/login
```

## Live evidence

| Check | Result | Evidence |
| --- | --- | --- |
| Public login | Holds | GET returned HTTP 200. HTML title was `Sign in — Orbit2`. Application name, Open Graph title and site name, and Twitter title were Orbit2. |
| Public logo | Holds | HTML contains the orbit SVG mark and Orbit2 wordmark. The supplied screenshot shows the same mark and wordmark. |
| Health | Holds | GET `/api/health` returned HTTP 200 and `{"status":"ok"}`. |
| Readiness | Holds | GET `/api/ready` returned HTTP 200 and `{"status":"ok","version":"0.1.0"}`. It did not return a source SHA. |
| App rollout | Holds | `orbit-prod-app:10`, desired 1, running 1, pending 0, failed tasks 0, rollout `COMPLETED`. One PRIMARY deployment. |
| Load balancer | Holds | Target `10.42.0.76:3000` was `healthy`. |
| Running image | Holds | Task `7dbc5079e6a4499393a48c681f24c501` reports the same digest as task definition 10 and ECR. |
| Worker continuity | Holds at task level | Worker task `cd3c5aac16024399ad0c9d9284749787` remains RUNNING on `orbit-prod-worker:3`, started 09:41:35 UTC, before the trial. |
| Collaboration continuity | Holds at task level | Collaboration task `a508a89c37d2479891a6d1cf09cfb656` remains RUNNING on `orbit-prod-collab:4`, started 09:36:11 UTC, before the trial. |
| Runner availability | Holds at SSM level | Instance `i-0818afbc262c8dc99` was running and SSM Online. Last reported ping was 19:22:23 UTC. |

The app task started at 19:19:09 UTC. The rollout completed at 19:20:58 UTC. ECS container health was `UNKNOWN`, so this report uses the HTTP checks and load-balancer health. It does not claim an ECS container health check passed.

Running app image:

```text
879381253378.dkr.ecr.us-east-1.amazonaws.com/orbit-prod@sha256:55e2ea340ac6dc10e55da052eac59dda23845b59aabbbea730c7c14a24dc6718
```

ECR tags this digest `89ae85b86700819ce43c4e937f774d1495ca2227-arm64`, pushed at 19:16:27 UTC. Task definition 10 specifies ARM64 Linux.

Both worker and collaboration tasks retain baseline tag `5fb9ac7` and digest:

```text
sha256:76b42cf9425f64dd88b9be9bd72ae79bdd8b3059e8f448009d4d78687e812976
```

ECR independently maps the baseline tag to this digest. Both services report desired 1, running 1, pending 0, and completed deployments from before the trial. These observations support task continuity. They do not prove that each user session or background job survived.

## Screenshot

I inspected `.factory/artifacts/C016-Orbit2-production.png` directly. It is 1280 by 900 pixels and 73,017 bytes. The browser tab shows `Sign in — Orbit2`. The address bar shows `d34gensxckzcy7.cloudfront.net/login`. Chromium omits the scheme in its displayed address. The page shows the Orbit2 wordmark, orbit mark, and normal login form. No visible layout fault was found.

SHA-256:

```text
c747eb3d44a4166b31b5a872ea773a007d122554014a60e27e2fbd9c693aa841
```

This is inspection of the supplied raw artifact, not a new capture by this verifier. The image proves visible browser chrome and page content. The image alone cannot prove its capture host or exclude all image alteration. Fresh HTTP evidence agrees with it. I did not open or control a Mac browser.

## Actor and source evidence

CloudTrail event `8a53ba5c-61b8-4381-a5c5-beb756e4582f`, at 19:17:35 UTC, records UpdateService for cluster `orbit-prod`, service `orbit-prod-app`, task definition `orbit-prod-app:10`. Its actor is:

```text
arn:aws:sts::879381253378:assumed-role/factory-runner-role/i-0818afbc262c8dc99
```

Task definition 10 has the same registeredBy actor and was registered at 19:17:27 UTC. This proves runner-role deployment provenance. The verifier's own STS identity was the AWS IAM work user in account `879381253378`; it is separate from the deployment actor.

Existing SSM invocation `1ccde50e-7182-4cf1-98e1-c7653598dfe3`, at 18:48:15 UTC, returned exit 0 for a baseline-to-HEAD source diff and `git diff --check` in `/home/ubuntu/projects/orbit-C016`. The complete displayed diff names two files:

- `app/layout.tsx`: changes Orbit to Orbit2 in the title template, default title, application name, Open Graph name/title, and Twitter title.
- `components/brand/orbit-logo.tsx`: changes Orbit to Orbit2 in the accessible label and wordmark. It does not change the SVG shape or behavior.

Existing invocation `8d509cf1-a035-404c-9d5e-db806b712b9f`, at 18:49:14 UTC, reports HEAD `89ae85b`, author `aliprogrammin`, and no output from `git status --short`. This is historical source evidence, not a fresh checkout inspection.

Existing invocation `76fc41e3-6bcd-4adb-981f-3c6bd63732c1` returned the temporary assembly Dockerfile. It uses the exact baseline digest above, replaces `.next`, copies the two title source files, and sets `ORBIT_GIT_SHA=89ae85b86700819ce43c4e937f774d1495ca2227`. The public HTML has the same full SHA in `data-dpl-id`. These records agree with the ECR tag. They do not constitute a signed source-to-image attestation or a byte-level audit of compiled output.

Existing SSM command metadata includes a `/usr/local/bin/ccw -p` invocation in the trial worktree. It supports use of the ccw executable. It does not prove the signed-in provider account. No agent response or prior report is used as proof of success. Discovery of command metadata exposed an implementation instruction; verdicts above rely on raw source output and live checks instead.

## Task settings and data limits

I compared selected fields of app task definitions 8 and 10. Only image and command differ within this selection. The task role, execution role, network mode, volumes, CPU, memory, runtime platform, ports, mounts, log configuration, health configuration, environment variable names, and secret names match.

Task definition 10 overrides startup with `npm run start`. Historical Dockerfile output from invocation `f778c3dc-c9a5-4690-a2a0-889dbdc36f1f` shows the repository default command runs migrations and seed code before start. The trial override avoids that default startup chain.

Environment values and secret values were not read or compared. This was not a full task-definition equality check. No database snapshot, row count, audit log, or authenticated product state was inspected. Thus no-data-change and complete behavior preservation remain unproved.

A live runner and unchanged worker/collaboration tasks do not prove Harness service health or individual agent-session continuity. No fresh runner process listing was available. Authenticated Harness and Orbit access would be needed to verify existing work, session identities, access, and user flows. No login, session mutation, or test data creation was attempted.

## Commands and results

All AWS reads used `--region us-east-1` where applicable. Commands below are read-only. No new SSM command was sent.

- `curl -fsS -D - https://d34gensxckzcy7.cloudfront.net/login`: exit 0, HTTP 200, Orbit2 HTML. The tool display truncated the long HTML; the relevant title and logo were visible.
- `curl -sS -w '\nHTTP %{http_code}\n' https://d34gensxckzcy7.cloudfront.net/api/health` and the same command for `/api/ready`: exit 0, HTTP 200, bodies above.
- `aws sts get-caller-identity`: exit 0, account matched.
- `aws ecs describe-services --cluster orbit-prod --services orbit-prod-app` and the worker/collab query: exit 0, rollout and counts above.
- `aws ecs list-tasks`, `aws ecs list-services`, and `aws ecs describe-tasks --cluster orbit-prod --tasks 7dbc5079e6a4499393a48c681f24c501 a508a89c37d2479891a6d1cf09cfb656 cd3c5aac16024399ad0c9d9284749787`: exit 0, task evidence above.
- `aws ecs describe-task-definition --task-definition orbit-prod-app:8` and `orbit-prod-app:10`, with selected-field queries: returned definitions. `diff -u` displayed the expected image and command changes. This was a comparison, not a zero-difference test.
- `aws ecr describe-images --repository-name orbit-prod` for the trial digest and baseline tag: exit 0, mappings above.
- `aws elbv2 describe-target-health` for target group `orbit-prod-app-tg/1e80acb6440725c1`: exit 0, healthy target.
- `aws cloudtrail lookup-events --lookup-attributes AttributeKey=EventName,AttributeValue=UpdateService --start-time 2026-09-08T19:00:00Z`: exit 0, matching event above.
- `aws ec2 describe-instances --instance-ids i-0818afbc262c8dc99` and `aws ssm describe-instance-information`: exit 0, runner running and Online.
- `aws ssm list-commands`, `list-command-invocations`, and `get-command-invocation` for the IDs above: exit 0, existing records only. Broad invocation output was truncated; no completeness claim depends on that list.
- `stat` and `shasum -a 256 .factory/artifacts/C016-Orbit2-production.png`: exit 0; image inspected with the image viewer.

Access/check errors:

- The first HTTP loop reused zsh's special `path` variable. It failed with `zsh:1: command not found: curl` and `command not found: aws`, exit 127. A fresh shell with `check_route` corrected this verifier error and returned the successful results above.
- `ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=8 ubuntu@44.213.178.145 ...`: exit 255, `ssh: connect to host 44.213.178.145 port 22: Operation timed out`. No remote command ran.
- Local `git cat-file -t 5fb9ac72e8293e6336d96384ad3b8be0fe452a56`: exit 128, `fatal: git cat-file: could not get object info`. The local harness repository does not supply that source object.

No source files, cloud state, product data, or agent sessions were changed. No build or deployment was started. No child agent was started. The only file written by this verifier is this findings file. No ticket, prior report, credential file, environment file, or token was read.

## Phase 2 - fresh runner evidence

The parent authorized new read-only SSM commands for this phase. The checks below ran during the restore wait. The verifier submitted diagnostic SSM requests but did not deploy, change source, change service settings, or disturb sessions.

SSM check `deb70f5b-9b2d-4785-97c7-e24fb2c21509` returned Success, response code 0. Sanitized `ccw auth status --json` returned:

```json
{"loggedIn":true,"authMethod":"claude.ai","email":"Ali.Almadhoob@beyon.com","org":"Beyon"}
```

The launcher `/usr/local/bin/ccw` sets `CLAUDE_CONFIG_DIR` and refers to `/home/ubuntu/.claude-work`. The `ccp` alias in `/home/ubuntu/.bashrc` is `claude --dangerously-skip-permissions`; it has no explicit profile override. This was checked with a safe word list in SSM command `9a0a40f0-9b65-4d17-b361-c21da3a41423`, which returned Success, code 0. No profile credential or secret configuration file was opened. These checks establish the work identity used by the ccw launcher at check time. They do not authenticate the default ccp profile or prove historical identity for every operation.

Fresh git output confirms trial HEAD `89ae85b86700819ce43c4e937f774d1495ca2227` has baseline `5fb9ac72e8293e6336d96384ad3b8be0fe452a56` as its direct parent. The diff is exactly two files, seven insertions, seven deletions, all Orbit-to-Orbit2 labels in the files described in phase 1. Worktree status is clean. The original checkout remains on branch `chore-title-orbit1`, HEAD `d6a8896d6aa6013b63b2ddf02059ddb12fde66c9` at check time. No pre-trial observation of that original checkout is available to this verifier, so unchanged history there is not independently proved.

SSM check `0f80a763-00d8-49c8-9456-50c4115874fc` returned Success, code 0. Service state was active/running for each row:

| Service | Main PID | Main process start, UTC | Restart counter |
| --- | --- | --- | --- |
| factory-bridge | 161658 | 2026-09-05 12:47:49 | 0 |
| factory-evidence-browser | 94825 | 2026-09-05 05:49:31 | 9 |
| factory-ttyd | 62937 | 2026-09-05 03:12:10 | 0 |
| harness-ui | 694640 | 2026-09-07 16:23:57 | 0 |
| herdr-server | 30229 | 2026-09-04 07:02:26 | 0 |
| herdr-session@factory-todo | 30422 | 2026-09-04 07:02:49 | 0 |

The evidence-browser restart counter is historical. Its current process started days before this trial, so the counter does not show a trial failure. Local HTTP GET checks returned port 3112: 200, port 8080: 302, and port 7681: 200. System metadata maps the Harness UI main PID to the listener on 8080. The 302 proves an HTTP response, not an authenticated Harness session.

Process names and start times showed several Claude processes from September 5 and 7, and one from September 8 at 18:27:54 UTC. These processes predate the trial rollout. No full process arguments or environment were read.

Continuity limit: service start times and old live processes support service/process continuity. They do not prove each agent session's identity, transcript, pending job, terminal state, or authenticated product behavior. No database comparison was made. These are limits of evidence, not observed failures.

Restored screenshot `.factory/artifacts/C016-Orbit-production.png` was independently viewed. It shows the Orbit tab title, Orbit logo, and real Chromium address bar with the same production `/login` address. SHA-256 independently matches:

```text
caf8aa32ed2901db3ff5ba418652984e7cf66105f29baf64f204427c400ae4c9
```

This verifier inspected the supplied capture and did not control a Mac UI.

## Phase 2 - final result after restore completion

Final observations: 2026-09-08, 19:31 UTC. The restored release passes the scoped checks. No concrete failure remains in the restored title, image, rollout, source, or service checks.

Restore SSM command `e2d6c7ec-61af-4302-86c8-6a6ecf6c746e` returned Success, response code 0, with empty stderr. It ran from 19:25:57 to 19:30:52 UTC. I read its output, then ran the final live checks. Two AWS waiter attempts reached their retry limits while the command was InProgress; a third returned exit 0. These wait limits were not restore failures. All local waiter process handles were collected.

| Final requirement | Independent result |
| --- | --- |
| Orbit at the same production URL | Live `/login` returns `Sign in — Orbit` and two Orbit wordmarks. The supplied restored screenshot agrees. |
| Safe original image | Running app task `db411c591b74498093e024578b57d54c` reports baseline tag `5fb9ac7` and digest `sha256:76b42cf9425f64dd88b9be9bd72ae79bdd8b3059e8f448009d4d78687e812976`. |
| Completed restore rollout | `orbit-prod-app:9` is the sole deployment, COMPLETED, desired/running 1, pending 0, failed tasks 0. |
| Safe startup | Task definition 9 specifies ARM64 Linux and command `["npm","run","start"]`. It uses the original image with the migration/seed startup chain overridden. Revision 9, rather than original revision 8, is the expected safe restore. |
| Health and readiness | Both live endpoints return HTTP 200. Health returns `{"status":"ok"}`; readiness returns `{"status":"ok","version":"0.1.0"}`. |
| Target health | Load-balancer target `10.42.1.145:3000` is healthy. |
| Source restored | HEAD is revert commit `4ea6e907cf3a4c09561e7d17fcfd562837d88b7a`. HEAD and baseline source trees both equal `40655f2889a839219bdf1706b27179ba9e835cb0`. |
| Worktrees | Trial and original checkout status output is empty. Original checkout remains `chore-title-orbit1` at `d6a8896d6aa6013b63b2ddf02059ddb12fde66c9`, the same as the earlier fresh check. |
| Worker and collaboration | Same task IDs, start times, baseline image digests, and RUNNING states as phase 1. Both services remain COMPLETED with 1 running and 0 pending. |
| Harness services | Final SSM check confirms bridge, ttyd, Harness UI, herdr server, and factory-todo session service remain active/running with unchanged start times and restart counters of 0. |

CloudTrail event `cb4e8b29-7e21-449a-bda7-57de6126ac64` records the restore UpdateService to `orbit-prod-app:9` at 19:26:24 UTC. The actor is the same `factory-runner-role/i-0818afbc262c8dc99` assumed role as the trial deployment.

Final SSM check `8a327618-b2fc-4481-9e3c-99ccc0b15f7c` returned Success, code 0, empty stderr. It ran git log, tree-ID reads, a title-file diff, both worktree status reads, original branch/HEAD reads, and selected systemctl properties. Equal Git tree IDs prove the entire committed source tree matches baseline without reading file contents outside the two title files. This does not prove equal runtime data.

The post-completion AWS commands `describe-services`, `describe-tasks`, `describe-task-definition`, `describe-target-health`, and the filtered CloudTrail lookup all returned exit 0. The live HTTP checks returned the results above. No broader user-workflow tests or app data access were performed.

### Concrete failures

None observed in the scoped final checks. Restore command output reports an initial unsupported `git revert --no-verify` attempt followed by a successful retry. The independently verified revert commit and baseline tree match show no unresolved source failure.

### Remaining evidence limits

- Work authentication is proved at the ccw status-check time. The launcher pins `/home/ubuntu/.claude-work`. The ccp alias has no profile path or `CLAUDE_CONFIG_DIR` override. Its usual default would be `/home/ubuntu/.claude`, but an inherited override could change that. No process environment or default-profile credential file was read, so ccp's effective profile and account are not asserted.
- Harness service/process continuity is supported by unchanged start times and live HTTP responses. Individual agent sessions, transcripts, user jobs, data integrity, and authenticated behavior were not inspected. These limits are not concrete failures.
- Readiness exposes version `0.1.0`, not a source SHA. The running digest and source-tree checks provide separate image and source evidence.
- The restored screenshot was supplied by the parent and independently viewed and hashed. This verifier did not perform the capture or control the Mac.

All verifier SSM checks and restore waits are complete. No verifier child agent, build, deployment, or background wait remains active.
