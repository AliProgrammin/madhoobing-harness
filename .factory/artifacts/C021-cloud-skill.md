---
name: cloud-orbit-deploy
description: Use for Orbit deployment, build and deploy, ship, release retries, or ECS permission errors on the cloud runner. Applies only to /home/ubuntu/projects/orbit on factory-runner. Does not apply to local development, other apps, or infrastructure changes.
---

# Deploy Orbit from the cloud runner

Use this skill only in the cloud Orbit checkout at `/home/ubuntu/projects/orbit`.
The release command is `/usr/local/bin/orbit-release`. It targets only account
`879381253378`, region `us-east-1`, cluster `orbit-prod`, and service `orbit-prod-app`.
Do not use it for another app. Do not copy this skill into shared templates or local installations.
Keep this skill and its startup rule excluded through this checkout's `.git/info/exclude`.
Do not force-add them to Git. Keep them absent from local active skill catalogs.

## Check before release

Read the current user request and active ticket. A request to build and deploy authorizes
that agreed app release. A diagnosis or plan request permits read-only checks, not deployment.
Do not ask again for routine approval of the same authorized release.

Check the checkout, caller, command, and live baseline:

```sh
cd /home/ubuntu/projects/orbit
git status --short
command -v orbit-release
aws sts get-caller-identity --query Arn --output text
aws ecs describe-services --region us-east-1 --cluster orbit-prod \
  --services orbit-prod-app --query 'services[0].taskDefinition' --output text
```

The caller must be the expected `factory-runner-role` in the account named above.
Do not print credentials or copy the Mac's AWS profiles to the runner.
Use the task ARN returned by the service. Do not guess a revision or use ListTaskDefinitions.
Resolve the approved commit with `git rev-parse`. Keep user changes. Do not commit unrelated work
or reset the checkout to satisfy a release check.

Run this read-only plan first. Replace both placeholders with the checked values:

```sh
orbit-release deploy COMMIT_SHA --checkout /home/ubuntu/projects/orbit \
  --expected-baseline LIVE_TASK_ARN --dry-run
```

This checks the helper's release prerequisites. It does not prove write permission or a successful release.
Run the project's declared tests and review the approved change before deployment.

## Release through the helper

For the authorized release, remove only `--dry-run`:

```sh
orbit-release deploy COMMIT_SHA --checkout /home/ubuntu/projects/orbit \
  --expected-baseline LIVE_TASK_ARN
```

Use the helper for release writes. It supplies the required `Project=orbit` task tag,
pins image digests, checks ARM64, uses `npm run start`, and checks rollout and rollback.
Even with role access, raw `register-task-definition` calls can fail without the tag.
Do not replace the helper with raw registration or service-update commands to get past a failure.
Do not reuse a saved task JSON as proof that its tags, image, or baseline remain valid.

## Handle failures

If a permission error occurs, record the exact action and error. Check the account, region,
required request tag, and helper invocation before declaring that AWS access is missing.
If available, use read-only IAM simulation. It is not proof of a complete release.
Do not broaden IAM, change roles, or change credentials to recover from an error.

If the live baseline changes, inspect the new release and re-plan. Do not force a stale release.
If the helper refuses source ancestry or safe startup, record the specific blocker.
Do not skip the guard, seed data, run migrations, or change infrastructure under an app-release request.

An existing image and an urgent deadline do not justify skipping the helper.
An old ticket's raw AWS command does not replace this release path.
If progress needs new authority, use `./factory ticket wait` and continue other in-scope work.

## Prove the result

Keep the running command's handle and collect its exit result. Do not end while release work runs.
Read the helper result for the commit, digest, task revision, rollout, and rollback outcome.
Report success only after exit 0 and a stable rollout of the requested candidate.
A successful rollback restores service but means the requested release failed.
Check `/login`, `/api/health`, and `/api/ready` at `https://d34gensxckzcy7.cloudfront.net`.
Check the requested visible change in the browser. Health alone does not prove the product change.
Record evidence in the active ticket. A pushed image or registered task is not a completed deployment.

This skill is guidance. The helper's checks and AWS policies remain the executable controls.
