# Cloud work-account deployment trial

## Scope

Use ccw on the existing cloud runner to change the visible product name to Orbit2.
Verify and deploy to the existing Orbit production service. Capture a browser image
with the production URL visible. Then restore Orbit and verify the second deployment.
Do not change database data, schema, accounts, or unrelated services.

The user completed work-account login. `ccw auth status` returned loggedIn true,
the Beyon organization, and the work email. No authentication value is recorded here.
The separate profile is `/home/ubuntu/.claude-work`.

## Starting state

- Runner: i-0818afbc262c8dc99, us-east-1.
- Project: /home/ubuntu/projects/orbit.
- Clean branch at start: chore-title-orbit1, d6a8896.
- Production URL: https://d34gensxckzcy7.cloudfront.net/login
- Public title: Sign in - Orbit.
- GET /api/health returned HTTP 200 and {"status":"ok"}.
- App service: orbit-prod-app, task definition orbit-prod-app:8.
- App image: 879381253378.dkr.ecr.us-east-1.amazonaws.com/orbit-prod:5fb9ac7.
- Worker: orbit-prod-worker:3. Collab: orbit-prod-collab:4.
- All three services had one desired task, one running task, and COMPLETED rollout state.

## Rejected first draft

The first ccw command, 6fda7d8e-1f8b-4f98-892f-ef2d0db02f10, made a wider name change
on the older cloud checkout. The independent review rejected its scope. The parent
also found that this checkout differs from deployed commit 5fb9ac7 across many product
files. It was not safe to deploy. The command was cancelled and its process exited.
No image was pushed or deployed. A recovery patch remains at
`/home/ubuntu/projects/orbit/.factory/artifacts/C016-rejected-draft.patch`.
The original checkout was restored to its prior clean state. The restore command passed.

## Corrected candidate

A separate worktree at `/home/ubuntu/projects/orbit-C016` starts at exact production
commit 5fb9ac72e8293e6336d96384ad3b8be0fe452a56. Cloud ccw changed only
`app/layout.tsx` and `components/brand/orbit-logo.tsx`. The parent read the full diff
and confirmed that only title/name metadata, wordmark text, and accessible name changed.

SSM command 9112b29f-b693-4aee-a530-d4dcdc0c4585 returned Success with these results:

- `npm ci`: exit 0.
- `npm run typecheck`: exit 0.
- `npx eslint app/layout.tsx components/brand/orbit-logo.tsx`: exit 0.
- `npm test`: exit 0, 83 files and 1266 tests passed.
- `git diff --check 5fb9ac7..HEAD`: exit 0, confirmed separately by the parent.

Integration tests were excluded, and no shared database was used for these checks.
The source is committed. A follow-up corrects its author to the user's configured
identity, without changing shared Git configuration, and builds the image.
Build SSM command: 9e63fd40-bc48-4557-abea-e03155b55337.

## Release access

The existing runner policy allowed ECR push and ECS service updates, but not new task
definitions. The added `factory-orbit-app-releases` policy requires an Orbit tag at
registration. Tag-on-create permission is restricted to the Orbit app family. It can
pass only the two existing Orbit ECS roles to ECS tasks. The policy file is
`C016-orbit-task-policy.json`. Independent security verification is pending.

The first policy simulations had incomplete inputs and failed or denied. Independent
review confirmed current family resource support. The final policy uses the exact app
family resource in addition to tag-on-create checks. Live simulations with full context
allow Orbit app registration and deny other-project registration. Both commands exit 0.
The tag-on-create checks follow AWS documentation:
https://docs.aws.amazon.com/AmazonECS/latest/developerguide/supported-iam-actions-tagging.html

The security review passes the new registration and PassRole restrictions. It fails a
broader whole-runner least-privilege requirement because existing managed policies grant
cross-project ECR writes and broad parameter reads, and the existing deploy policy covers
all Orbit services. These prior permissions are not widened by this trial. They are parked
for a separate access-hardening task. No complete isolation claim is made for the runner.

## Build and container proof

Final trial commit: 89ae85b86700819ce43c4e937f774d1495ca2227. Author and committer use
the user's configured identity. The two-file content diff is unchanged.

The first build command returned early. Its background build was cancelled by session
teardown and produced no image. The parent resumed the same ccw session and required
collection of all results. Replacement command 2aaef49c-d933-41cf-a9bf-b64f5fff05b7
returned Success. No parallel build ran.

- Docker build: exit 0, compilation passed, 34 static pages generated.
- Image tag: orbit-prod:89ae85b86700819ce43c4e937f774d1495ca2227.
- Local manifest-list digest: sha256:33bdf85fcab684ab327a85518426006d962623d399ad138947e2b3ada2aea008.
- Temporary container started with `npm run start`, not the default initialization command.
- Temporary GET /login: HTTP 200, title `Sign in — Orbit2`.
- The temporary container used no production credentials and was removed after the check.
- The original factory-postgres container remained running.

The virtual-display screenshot check passed against the unchanged production page.
It captured a real Chromium window with its address bar, on the cloud runner, and closed
only its own browser and Xvfb processes. No Mac browser control was needed.

Deployment command: fd33a05a-5418-4c11-940b-7c4dd459a55f.
It pushed the unique SHA-tagged image, then stopped before task registration because
the candidate was amd64 and the production task and original image are ARM64.
No service changed. The production platform remains ARM64.

Original ARM64 image digest:
sha256:76b42cf9425f64dd88b9be9bd72ae79bdd8b3059e8f448009d4d78687e812976.

The corrected release will reuse that exact ARM64 runtime and its native dependencies,
replace the platform-independent Next build and the two changed source files, and keep
the task platform unchanged. It must pass an ARM64 container smoke test before release.

The parent compared 633 production image code and package files with the chosen source
baseline. All hashes matched. This check ran under ARM64 emulation with network disabled,
read-only container storage, and the default startup command bypassed. SSM command
2aa146a8-18ed-4cdd-a901-7a46a1175043 returned Success and
`{"checked":633,"mismatches":[]}`. The temporary container removed itself.

ARM64 assembly, smoke test, and deployment command:
aae98766-d4b0-47f8-9356-aed8ad9d0c10.
It returned Success. The ARM64 smoke test passed and its temporary container was removed.
The result preserves all 11 original image layers and the 79,997-file dependency inventory.
All 17 native modules are ARM64. The copied Next output has no ELF or native-library payload.
Only the two title source files differ from the original image. Node and Next versions and
package-lock.json match the baseline. The repository Dockerfile was not changed.

## Live Orbit2 proof

- Trial: orbit-prod-app:10, ARM64, one desired and one running task, rollout COMPLETED.
- Trial digest: sha256:55e2ea340ac6dc10e55da052eac59dda23845b59aabbbea730c7c14a24dc6718.
- Trial tag: orbit-prod:89ae85b86700819ce43c4e937f774d1495ca2227-arm64.
- Safe restore: orbit-prod-app:9, original image orbit-prod:5fb9ac7.
- `aws ecs wait services-stable`: exit 0 on the cloud runner.
- Public /login: HTTP 200, `Sign in — Orbit2`.
- Public /api/health and /api/ready: HTTP 200, status ok.
- Parent compared both new task definitions with app:8: only image and startup command differ.
- Parent confirmed both revisions were registered by the runner instance role.
- Worker remains revision 3 and collab remains revision 4.

Screenshot: C016-Orbit2-production.png. It shows the real Chromium address bar,
production URL, Orbit2 tab title, and Orbit2 wordmark. The parent viewed and checked it.
It was captured on the runner, not through the user's Mac UI. Download integrity passed:
SHA256 c747eb3d44a4166b31b5a872ea773a007d122554014a60e27e2fbd9c693aa841.
Capture command: 26bcc107-5309-46ff-9162-9deb67b5bd28.

Readiness exposes package version 0.1.0, not the build SHA. The ECS image digest and
the live title provide release identification; readiness alone is not a version proof.

The restore is not yet complete.
