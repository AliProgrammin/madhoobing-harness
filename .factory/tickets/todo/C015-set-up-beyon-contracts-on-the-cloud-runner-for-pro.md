---
id: C015
title: Set up Beyon Contracts on the cloud runner for production deployment
milestone: 
blocked-by: []
waiting-on: May I set up Beyon Contracts on the production cloud runner, with a new access rule and a deploy key? - default: I wait and make no cloud change
owner: agent
waiting-since: 2026-12-08T07:47:47.586Z
needs: no-undo
tried: The plan is written. I made no cloud change. The failing deploy log shows the missing access rule.
context: Beyon Contracts must deploy to production from the cloud runner (AWS account 879381253378, eu-west-1, runner i-0818afbc262c8dc99). The deploy fails today: the GitHub sign-in to AWS has no access rule and the runner has no deploy key.
yes:
asked-by: 77e2b5e0-ad42-4abb-9448-6cac6254cb72
options: Go, with a review step - I write each access change, show it to you, and apply it only after your OK | Go now - I make the access rule and the deploy key in one session, then report each change | Not now - no cloud change, and the production deploy stays broken
recommend: Go, with a review step - a wrong access rule in production is hard to see later, so you check each change before it is live
---

## Goal

The existing cloud runner can edit and test Beyon Contracts and deploy to its existing production environment after an explicit ship instruction.

## Done when

- [ ] The cloud Harness opens a separate Contracts checkout and Claude session without ending existing sessions.
- [ ] A repository-specific deploy key allows fetch and push. No personal credential is copied to the runner.
- [ ] Declared checks and a Linux image build pass on the runner, with isolated test data and no production writes.
- [ ] Deployment permissions cover the named Contracts production resources and required roles. Negative access checks and an independent review pass.
- [ ] A preflight checks the production account, region, stack, source commit, current image, and deployment access without executing a change set.
- [ ] The project records the ship-only deployment command, post-deploy checks, and image rollback procedure. It states that image rollback does not undo migrations.
- [ ] The report distinguishes configured access from a completed live deployment. No production deploy runs without a ship instruction.

## Notes

D087 selects existing production: account 879381253378, eu-west-1, BeyonContractsStack, https://dp96mbyrcrpzo.cloudfront.net.
Use runner i-0818afbc262c8dc99 in us-east-1. Add only Beyon-TeamAI/beyon-contracts.
Setup scope permits a repository deploy key, runner checkout and session, required dependencies, and scoped deployment IAM configuration.
Preserve Orbit, other sessions, production data, and existing application behavior. No staging, real test contracts, secrets output, or personal credential copies.
The canonical manual CDK route requires scoped deployment access. Do not grant account-wide CDK administrator access for convenience.
The latest GitHub workflow failed at Configure AWS credentials (OIDC). A push to main can trigger that workflow. Validate or constrain that path before enabling pushes.
The setup proof does not execute a production deployment or migration. A live deployment proof requires a separate explicit ship instruction.
High-risk verification requires an independent reviewer before cloud permission changes become usable.
