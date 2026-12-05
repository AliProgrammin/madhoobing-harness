---
name: release-readiness
description: One-page production and high-risk release check covering env vars, migration rollback, health checks, and error logging. Use only before a production deploy or a high-risk release, never on ordinary tickets.
harness: true
order: 9
menu: one-page check of env vars, rollback, health check and error logging before a production deploy
---

# Release readiness

Run this one-page check only before a production deploy or a high-risk release. Skip it for normal tickets, local work, and low-risk changes.

Answer each of the four checks against the real deploy target before release. Keep the report to one page.

## 1. Environment variables and secrets

- List every required environment variable and check that each key exists in the target environment.
- Check that default fallback values do not hide a missing production key.
- Check that no secret sits in git, build output, or application logs.

## 2. Migration and rollback safety

- Check that every schema or data change stays backward compatible with the running app version.
- If a change is not backward compatible, write and test the rollback command before deploy.
- Name the exact command or step to revert the release to the prior build.

## 3. Health check and smoke path

- Run the live health endpoint right after deploy and record its status code.
- Run one core user flow on the live target right after deploy.
- If either check fails, stop the rollout and run the rollback step.

## 4. Error logging and alerts

- Check that uncaught errors and failed background jobs write observable logs.
- Check that production alerts reach the owning person or channel.
- Keep secrets and personal data out of every error log.

## Report

Write one short line per check with the command, target environment, and pass or fail result. If any check fails, mark the release blocked and list the exact gap.
