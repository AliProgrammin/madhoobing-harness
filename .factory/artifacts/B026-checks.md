# Cloud project list cleanup

Only `/home/ubuntu/projects/orbit` remains visible. Removed list entries:
factory-todo, harness-proof-cloud, madhoobdev, madhoobing-harness, orbit-C016, and todolist.
All seven folders remain intact. No agent session was stopped and no Orbit release occurred.

## Change and recovery

Registry removal records the hidden project path in preferences. Folder scans skip that path.
An explicit add restores it. Other preference fields remain unchanged.
Source commit: `c0b906a`.
The cloud source matched the local baseline before the change. Only registry.ts changed on cloud.
The cloud server bundle was built from its own checkout. Only harness-ui.service restarted.
Backups of registry source, server bundle, projects.json, and preferences.json are at
`/home/ubuntu/B026-list-e3lv9vgh`. The project folders were not moved or deleted.

## Checks

- `npm run typecheck`: exit 0.
- `npm test` in the UI package: exit 0, 90 tests passed.
- `npx vite build -c vite.server.config.ts`: exit 0 locally and on the cloud runner.
- Independent review: no concrete defects. Focused core tests: nine passed.
- Live cloud registry scans: three runs returned only orbit.
- All seven original paths remain directories.
- Agent service PIDs did not change: herdr-server 309915, Orbit session 310060, factory-bridge 311747.
- Cloud HTTP returned 302 to the sign-in route. The web service is active.
- Deployment SSM command: `525efab8-32d4-4a95-934d-b1188b85af4f`, Success.
- Live scan proof SSM command: `17ba2637-6371-408b-a47b-722ea6d54c58`, Success.

## Initial check failures

The first local type check failed with `tsc: command not found`. Installing locked dependencies
with `npm ci --ignore-scripts --no-audit --no-fund` exited 0. The checks then passed.
Npm reported a Node engine warning and dependency deprecation warnings.
The first remote Git status ran as root and returned `detected dubious ownership`.
The status check passed as the repository owner. No safe.directory setting changed.

The deployed list was checked through the same registry scan used by the web handler.
No browser screenshot was taken. Refresh the cloud page to see the updated list.
