# M9 independent verification

Status: All M9 requirements hold, with the limits below.

## Runner and restored work

- Holds: AWS reports instance `i-0818afbc262c8dc99` running as `m7i.2xlarge` with both status checks OK. The instance still uses public IP `44.213.178.145`, volume `vol-06b49a097031e58e1`, and the `factory-runner-profile` role.
- Holds: A read-only SSM check reports 8 CPUs and 32,309,460 KiB RAM.
- Holds: `https://d2s1isbdxjbrjf.cloudfront.net/login` returns HTTP 200. The server-side Harness, bridge, evidence browser, ttyd, Herdr, and factory session restore units are active.
- Holds: The saved interactive Herdr sessions are running. Orbit has three idle Claude panes in `/home/ubuntu/projects/orbit`. Madhoobdev has one. Todolist has one Claude pane and one shell pane. The unattended tmux sessions use only `/home/ubuntu/factory-projects/...` and each has a Claude pane and a shell pane.
- Holds: The existing madhoobdev preview returns HTTP 200 on port 3001.
- Holds after one fix: The first aligned Orbit preview returned HTTP 500 from a stale generated Next cache. The cache was removed and only the preview was restarted. A new independent request returns HTTP 200 with title `Sign in — Orbit1`. The interactive checkout remains clean on `workspace-orbit1` at e07c353.

## Interactive and unattended Harness work

- Holds: The interactive todo, Orbit, and madhoobdev checkouts use `mode: local`. Their separate automation copies use `mode: cloud`.
- Holds: The bridge config names only the three automation paths under `/home/ubuntu/factory-projects`.
- Holds: Each interactive and automation pair has Harness version 17, the same CLI hash, the same hook file set, and the same enabled project skills. Each has `factory`, `.factory`, Claude settings and skills, Codex hooks, the OpenCode plug-in, AGENTS.md, and CLAUDE.md.
- Holds: The local and cloud proof projects also use version 17 and the same CLI hash. This confirms the clone can have the same Harness structure when those files are tracked, or after `factory init` or `factory update`.
- Holds with a limit: The cloud app source is `fec8da1`. Its process runs from that checkout and serves HTTP 200 through HTTPS. The local source has later evidence, startup service, and release helper commits. These do not change the app bundle.
- Holds: The pre-restart project heads remain in place. The cloud Harness source retains the prior paste capture fix. Existing extra cloud files remain present. The automation copies use separate Git and Harness state.

## yas profile

- Holds: A fresh interactive shell resolves `ccp` as its existing alias and resolves `ccw` and `yas` as files. The installed yas hash matches the committed launcher.
- Holds: yas uses `/home/ubuntu/.claude-yas`, mode 700, clears the three account token environment variables, and forwards all arguments to Claude. All three isolated launcher tests pass.
- Holds: The existing ccw profile is still signed in. The yas profile reports signed out with auth method `none`. No account file or token value was read. The sign-in command is `yas auth login`.

## Equivalent real tasks

- Holds: The local fixture F001 is in Done. Its implementation commits use Ali's Git identity. `npm test` passed 4 of 4 tests in this independent run. The tests exercise `/health`, `/greet?name=Ali`, and the missing-name error through HTTP.
- Holds: The cloud fixture F001 is in Done. It has two implementation commits, one review fix commit, a board commit, a goal-done marker, checks, and review evidence. `npm test` passed 7 of 7 tests in a new SSM run.
- Holds: The local and cloud Harness screenshots show F001 in Done. The cloud ticket dialog shows every criterion checked. The cloud UI observation reports no page error.
- Limit: The local fixture now has tracked Harness version 17 update files. Its task code still passes and its implementation history is intact. The cloud fixture keeps the input `brief.txt` untracked, as the agent report states.
- Limit: The cloud UI observation used an isolated login and disabled terminal startup. The live Herdr API separately proves that the real cloud terminal sessions are running. This verification did not use Ali's Harness login.

## Update dialog and dependency patch

- Holds: The update dialog now keeps its header and action row fixed while its content scrolls. The visual proof at 480 by 420 pixels shows all actions inside the dialog.
- Holds: `npm run typecheck` passed. The real update browser check passed 40 of 40 checks. It covers 360 by 640 and 480 by 420 viewports, preview, defer, success, and failure states.
- Holds: The committed dependency change only updates the two js-yaml lock entries. Local and cloud installs resolve gray-matter to js-yaml 3.15.2 and build tools to 4.3.2.
- Holds: `npm audit --omit=dev --json` reports zero known production findings both locally and on the cloud runner. The 20,000-entry empty merge advisory sample is rejected locally in 5 ms and on the runner in 17 ms.
- Limit: The installed macOS app passes `codesign --verify --deep --strict`. A separate Gatekeeper `spctl --assess` check rejects it. This is outside the M9 ticket criteria, but the release report must not describe it as notarized or Gatekeeper-approved.

## Orbit production release

- Holds: SSM command `ff06c89d-7fe6-47d3-ac6b-978707260bd3` reports exit 0 for the cloud Claude work-profile release turn. The agent result records a successful 21-turn session and the completed release. The exact `orbit-release` command was allowed. Its separate file, curl, and AWS inspection attempts were denied by the narrow permission list.
- Holds: The clean C016 checkout is at e07c353. Commit 5fb9ac7 is its ancestor. Their diff has only `app/layout.tsx` and `components/brand/orbit-logo.tsx`, with 8 insertions and 8 deletions.
- Holds: ECR digest `sha256:0ae24f9e52164617836dae4e46b774e65b44ad70a1fdc4438ad512efb6f815d8` has the e07c353 release tag. Task `orbit-prod-app:13` uses this fixed digest on ARM64 Linux with entry point `npm` and arguments `run start`.
- Holds: The e07c353 package has `start` set to `next start` and has no prestart or poststart script. Task 13 is identical to the safe baseline task 11 after the app image and AWS registration metadata are removed from the comparison. It does not add a migration or seed path.
- Holds: The app service has one desired and one running task, no pending task, and one completed deployment. Worker revision 3 and collaboration revision 4 remain stable and unchanged.
- Holds: `/login`, `/api/health`, and `/api/ready` each return HTTP 200. Health and readiness report OK. The live page title is `Sign in — Orbit1`. The inspected production screenshot shows the Orbit1 browser title and visible wordmark.
- Holds: The final release helper hash matches the installed helper. Its 16 release tests pass after the isolated smoke container received a random one-use auth secret through a private temporary env file.

## Verdict by ticket

- C017: Holds.
- F040: Holds with the stated UI-auth and shared development environment limits.
- C018: Holds. Ali still needs to run `yas auth login`.
- B025: Holds.
- F041: Holds.
- C019: Holds.

Proof commands used AWS EC2 and ECS describe calls, HTTPS requests, SSM read-only shell checks, the two proof project test suites, the release and yas test suites, the update browser check, npm dependency inspection and audit, the YAML advisory sample, source diff review, screenshot inspection, and macOS signature inspection.
