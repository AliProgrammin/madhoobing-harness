# Orbit1 production proof

- The cloud Claude work profile ran the approved `orbit-release` command from the Orbit C016 checkout.
- The source preflight selected commit `e07c353b0e2a19bbf08acf474ebb72d0d38eee30`, based on deployed commit `5fb9ac72e8293e6336d96384ad3b8be0fe452a56` and safe task `orbit-prod-app:11`.
- The ARM64 image built from the committed archive. Its isolated container served `/login` before the image was pushed.
- The app service now uses task `orbit-prod-app:13` and fixed image digest `sha256:0ae24f9e52164617836dae4e46b774e65b44ad70a1fdc4438ad512efb6f815d8`.
- The app task has ARM64, entry point `npm`, and arguments `run start`. It does not run a migration or seed command.
- The app service has one desired and one running task, no pending task, and one completed deployment.
- The public login, health, and readiness routes return HTTP 200. The browser title and visible wordmark say Orbit1.
- The worker remains on revision 3. Collaboration remains on revision 4. Both are stable.
- The production browser image is `.factory/artifacts/C019-orbit1-production.png`.

The first agent attempt refused because the release checkout had no explicit ticket. The second stopped safely before push when the isolated smoke container lacked its own auth secret. The checked helper now creates a random one-use secret in a private temporary env file. It never reads or passes a production secret to the smoke container.
