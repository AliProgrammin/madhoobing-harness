# C016 independent pre-deployment verification

Date: 2026-09-08.

Verdict: FAIL for release under the title-only requirement. The candidate includes changes outside the product title. Session survival remains unproved.

## Scope and candidate

Requirement: Change only the visible product title from Orbit/Orbit1 to Orbit2. Preserve application behavior, database schema/data, auth settings, command names, infrastructure, and existing user and agent sessions.

Source: `/home/ubuntu/projects/orbit` on EC2 `i-0818afbc262c8dc99`, region `us-east-1`.

Reference commit: `d6a8896d6aa6013b63b2ddf02059ddb12fde66c9`.

Candidate: 20 modified tracked files over that commit. No staged changes or untracked files appeared in normal Git status.

Candidate content SHA-256: `b26da1fd0c86cb9585df347cb89aa2ce0bb075e8e4f14f5e19a57c30b7c33958`.
The hash covers each changed path, a NUL, its content, and a NUL, in Git diff path order.

I used HEAD as the source reference. I did not establish that HEAD matches the deployed artifact. Ignored generated files are outside this comparison.

The public site remains the baseline, as stated in the request. Its current title is not a candidate failure.

```text
https://d34gensxckzcy7.cloudfront.net
```

## Findings and minimum corrections

1. FAIL - The candidate exceeds the title-only scope.

   `app/layout.tsx:26` changes the title metadata to Orbit2. `components/brand/orbit-logo.tsx:56` and `:84` change the accessible name and wordmark. These changes meet the title requirement.

   The other 18 files change explanatory text, CLI output, email copy, and an agent skill. Examples include `cli/lib/client.mjs:27`, `cli/bin/orbit.mjs:11`, `lib/auth.ts:45`, and `lib/email.ts:68`. These are wider product-name changes, not title changes.

   Minimum correction: Keep the metadata and logo changes in the two title files. Remove the candidate changes from the other 18 files. Preserve all earlier work.

2. FAIL - A changed setup instruction names the wrong connector.

   `components/settings/connect-guide.tsx:215` retains the MCP configuration key `orbit`. Line 225 tells the user to find `Orbit2` in Cursor settings. `app/api/mcp/route.ts:125` also retains server name `orbit`.

   Minimum correction: Keep the connector instruction consistent with `orbit`. Do not rename the connector. The scope correction in finding 1 also removes this mismatch.

3. RELEASE GATE - The default deployment path does not establish data or session preservation.

   `Dockerfile:37` runs `npx prisma migrate deploy && npx tsx prisma/seed.ts && npm run start`. The seed source contains database create and update operations. The default Compose app does not override this startup command. `aws/deploy-ec2.sh` provisions infrastructure and generates new secrets. These existing paths do not fit this trial.

   This is an existing release-path risk, not a new code regression. I did not establish that the planned release uses either path.

   Minimum correction: Use an application-only release path that skips migrations, seed code, and infrastructure provisioning. Preserve the existing database, auth secret, origins, cookie settings, and agent configuration. Drain active requests before process replacement. Check an existing browser session and an existing agent session after release. Do not require a fresh login or token.

## Requirement results

| Requirement | Result | Source evidence |
| --- | --- | --- |
| Visible title becomes Orbit2 | PASS in source | Layout metadata and shared wordmark change. Auth layout and app shell use that wordmark. |
| Only the product title changes | FAIL | 18 additional files change other text and outputs. |
| Application logic stays unchanged | PASS for inspected diff | All 20 files equal HEAD after normalization of Orbit1 and Orbit2 to Orbit. Manual diff review found text substitutions only. |
| Database schema and write logic stay unchanged | PASS for inspected diff | No changes in Prisma, API routes, action definitions, or database logic. Actual database contents were not inspected. |
| Auth settings stay unchanged | PASS for inspected diff | Only email text changes in auth.ts. Session expiry and refresh remain seven days and one day. SSO and API auth source match HEAD. |
| Command and tool names stay unchanged | PASS for inspected diff | CLI package, config, MCP route, and action registry match HEAD. The executable and server name remain orbit. |
| Infrastructure stays unchanged | PASS for inspected diff | AWS source, Dockerfile, Compose, and deployment scripts match HEAD. No deployment occurred. |
| Existing user and agent sessions remain intact | NOT PROVED | No candidate deployment or authenticated session test occurred. Source compatibility alone cannot prove continuity through replacement. |

## Checks and limits

SSM commands ran as ubuntu after the first attempt failed with `fatal: detected dubious ownership in repository`. No Git configuration changed. Remote `rg` was unavailable. I used Git file lists and targeted source reads.

Completed checks:

- `git diff --check HEAD`: exit 0.
- `git diff --exit-code HEAD -- prisma aws Dockerfile docker-compose.yml deploy.sh package.json package-lock.json cli/package.json cli/lib/config.mjs lib/session.ts lib/api-auth.ts lib/api-tokens.ts lib/sso.ts app/api lib/actions collab`: exit 0.
- A read-only Node comparison normalized Orbit1/Orbit2 to Orbit: all 20 files passed, exit 0.
- `git status --short --untracked-files=normal`: exit 0. The final status still listed the same 20 files.

Declared checks from `package.json` and `.github/workflows/ci.yml`:

- `npm run typecheck`, `npm run lint`, and `npm run test:coverage`.
- CI build: `npx next build`. Package build: `npm run build`, which also packs the CLI.
- `npm run actions:check`, included in the package `ci` script.
- Migration application and drift checks against a CI service database.
- `npm run test:integration` against the isolated test database.

I did not run these application checks because another cloud process owns the checks. Their results are not PASS in this report. No competing build started. No production migration or integration test ran.

Before release, associate green check results with the final candidate and establish its diff against the deployed baseline. The current working tree is not an immutable release identifier.

I did not read tickets, credential stores, environment files, token values, or prior implementation reports. I did not deploy, edit app code, or start child agents. I used the verify skill for evidence and the simple-english skill for this report.
