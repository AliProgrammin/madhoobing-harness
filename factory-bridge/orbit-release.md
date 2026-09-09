# Release the Orbit app

`orbit-release` releases the existing Orbit app in account `879381253378`, region `us-east-1`.
It updates only service `orbit-prod-app` in cluster `orbit-prod`.
The public app stays at `https://d34gensxckzcy7.cloudfront.net`.

## Install

The runner needs Python 3, Git, AWS CLI v2, Docker, and curl.
An x86 runner also needs ARM64 support through binfmt/QEMU.
The runner must have the existing Orbit app release permissions.

```sh
sudo install -m 0755 factory-bridge/orbit-release /usr/local/bin/orbit-release
```

## Release

Run the project checks and review the committed change first.
Use the checkout that contains the deployed source history.
Supply the candidate commit hash and the current app task ARN:

```sh
orbit-release deploy <commit> --checkout /home/ubuntu/projects/orbit-C016 \
  --expected-baseline arn:aws:ecs:us-east-1:879381253378:task-definition/orbit-prod-app:9 \
  --dry-run
```

Replace revision `9` with the current baseline.
The plan reads cloud state and checks source ancestry. It does not build or change cloud state.
`--plan` is an alias for `--dry-run`. The expected baseline argument is optional.

Remove `--dry-run` to build and release the approved commit:

```sh
orbit-release deploy <commit> --checkout /home/ubuntu/projects/orbit-C016 \
  --expected-baseline arn:aws:ecs:us-east-1:879381253378:task-definition/orbit-prod-app:9
```

Collect the command result before you report success.
The result records the commit, image digest, released task, and retained task for rollback.
The user must authorize the release before an agent runs this command.

## Release checks

The helper requires a stable app service whose task definition pins an immutable image digest.
It reads that baseline from the task definition. It does not need permission to list tasks.
ECR must identify that digest with tags for one source commit.
The candidate must descend from that commit. The checkout must have no tracked edits.
Both source commits must use `start=next start` without `prestart` or `poststart` scripts.
If ECS automatic rollback is enabled, the current task must already pin its image digest and use entry point `npm` with arguments `run start`.
This guard covers circuit breaker and alarm rollback. Prepare that stable baseline before release.

The build uses a Git archive of the selected commit.
It excludes untracked files, `.env*` files, private account folders, and common credential files.
It refuses archive links. These exclusions do not detect secrets hidden in ordinary source files.
Review the committed source before release.

Docker builds an ARM64 image with the fixed public app and collaboration URLs.
The helper checks the image architecture and starts a temporary container with `npm run start`.
The container uses a random one-use auth secret from a private env file. It uses no production
environment values and exposes `/login` on loopback only.
The helper removes that container after the check.

The image gets a unique commit tag in the existing ECR repository.
The ECR password goes to Docker through standard input. A temporary private Docker settings folder holds the login.
The task uses the immutable image digest, entry point `npm`, and command arguments `run start`.
The smoke container uses that same entry point and command.
The helper preserves the existing task settings, roles, environment values, and secret references.
It preserves task tags and supplies the required `Project=orbit` tag.
It replaces the app entry point and command to prevent the image default from running migrations or seeds.

The helper also registers a rollback task with the previous running image digest and the same safe startup command.
The rollback task keeps the other baseline settings. It cannot pull a changed image tag.

The helper checks the baseline again before task registration and before the service update.
It waits for a stable rollout, then checks `/login`, `/api/health`, and `/api/ready`.
If this release still controls the service, a failed rollout or public check selects the retained rollback task.
An outside service change prevents automatic rollback. The command reports the failure.

## Limits

The helper does not run migrations, seeds, or application tests.
It does not change the worker, collaboration service, IAM, database, or infrastructure settings.
It does not remove pushed images or registered task revisions after a failure.
Temporary build files and Docker login files are removed on normal exit or a handled failure.
A forced process kill can leave temporary files or a smoke container for manual cleanup.

ECS has no conditional service update in this path. The final baseline check reduces release races but does not lock other deployers.
Public readiness proves service health, not the visible product change. Check that change in a browser after release.

## Test without cloud access

```sh
node --test factory-bridge/test/orbit-release.test.mjs
```

The tests use temporary Git repositories and fake AWS, Docker, and curl commands.
