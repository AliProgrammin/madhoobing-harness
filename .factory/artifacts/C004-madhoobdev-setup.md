# C004 - madhoobdev runner setup

Date: 2026-09-05.

## Result

AliProgrammin/madhoobdev is registered on runner i-0818afbc262c8dc99 in us-east-1.
The checkout is /home/ubuntu/projects/madhoobdev at ee09f372bfa44746823d3a160a159cd04dbd11f0.
Its tracked files remain unchanged. No branch was pushed and no production deploy ran.

## Setup proof

- factory-codebase add madhoobdev: exit 0 after the public deploy key was installed on GitHub.
- GitHub deploy key 162349942, factory-runner-madhoobdev, grants write access to this repository alone.
- The harness is installed in cloud mode and excluded from the repository history.
- tmux session madhoobdev:0 runs Claude Code and shows an authenticated prompt.
- The existing factory-todo project in the cloud Harness has a madhoobdev session tab.
- The bridge start record lists todo, orbit, and madhoobdev. systemctl is-active factory-bridge returned active.
- A direct router test selected madhoobdev with confidence 0.99 for a madhoob.dev portfolio request. This test did not create an Orbit issue.

## Repository checks

- npm ci: exit 0.
- npm run validate:content: exit 0. Both bench articles passed validation.
- npm run build: exit 0. Next.js generated the home, bench, article, and services routes.
- npm run lint: exit 1. Actual output: `13 problems (7 errors, 6 warnings)`.
- npm run lint -- --ignore-pattern '.factory/**' --ignore-pattern '.claude/**': exit 1. Actual output: `12 problems (7 errors, 5 warnings)`.

The seven errors exist in the portfolio source: experience.tsx, booking.tsx, 3d-folder.tsx, stream-text.tsx, and use-media-query.ts.
The harness CLI adds one unused-variable warning when the default lint scans .factory.
These findings are not fixed by this setup ticket. Logs remain under the runner checkout's .factory/artifacts/setup-*.log.
The repository declares no test script or CI workflow in the inspected tree.

## Preview

tmux session madhoobdev-preview runs npm run dev -- --hostname 127.0.0.1 --port 3112.
The home and bench routes returned HTTP 200 on the runner.
Playwright opened both pages through an SSM tunnel. The home page rendered the portfolio with no console errors and one runtime warning. The screenshots are C004-madhoobdev-home.png and C004-madhoobdev-bench.png.
The cloud Harness Browser tab can open http://localhost:3112 through its authenticated preview proxy.
The preview process is a development session and is not configured to restart after a runner reboot.

## Remaining boundary

The live bridge state still identifies the service as Admin. F026 owns the Factory token change.
Automatic routing can run, but replies from the same Admin account are ignored until that identity is fixed.
This setup does not prove the full Orbit ticket-to-feature loop or image attachment delivery.
No Orbit code, UI, schema, or ticket was changed.
