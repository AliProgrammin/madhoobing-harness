---
id: C015
title: Set up Beyon Contracts on the cloud runner for production deployment
milestone: 
blocked-by: []
waiting-on: C015 changes IAM permissions and adds a deploy key on production account 879381253378. Do you say go to start it in a session for that goal? - default: I do not start it, and I make no cloud change
owner: agent
waiting-since: 2026-12-04T12:28:39.467Z
needs: no-undo
tried: The ticket and its plan are written. No cloud change was made.
context: Beyon Contracts is an app that must run on the cloud runner in production. The set-up changes access rules in the production AWS account and adds a key that can deploy. A wrong access rule in production is hard to see and to reverse, so the work starts only in its own session, on your word.
yes: I start this work in its own session, change the access rules, add the deploy key, and show you each change before it goes live
asked-by: 90321ef0-95dd-4b0d-a8c7-ed605a430e21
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
