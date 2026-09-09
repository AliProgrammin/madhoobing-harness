# C019 final source verification

Status: The helper fixes the three original findings in its own deployment and rollback path. One conditional release blocker remains: automatic ECS rollback can restore an unsafe original startup command. Effective runtime permissions and the exact title-only candidate remain root checks.

Source SHA-256: `6f4bde5f9bd9f675d0258cd119d8561f5d018eee94e696653ca26ca9bf5cf925`.

## Final-source results

- `node --test factory-bridge/test/orbit-release.test.mjs` - exit 0, 12 tests passed.
- `node --test .factory/artifacts/verify-C019-probes.mjs` - exit 0, 2 probes completed. One confirms the corrected helper rollback. The other confirms the automatic rollback gap; a passing probe means the defect was reproduced.
- Both candidate and retained rollback use an image digest, explicit `entryPoint=["npm"]`, and `command=["run", "start"]`. The helper checks both source commits for `start=next start` and rejects prestart/poststart hooks.
- The retained rollback uses the original running digest. It preserves the prior roles, environment, secret references, and platform. Its startup is the same explicit startup used by the smoke container.
- Public checks now require HTTP 200. JSON health and ready endpoints must also report status ok.

## Remaining finding

High risk, conditional on live service settings: ECS automatic rollback can bypass the retained safe task. The helper does not inspect `deploymentConfiguration.deploymentCircuitBreaker` or rollback alarms. If the original task starts with migrate/seed, automatic rollback can start that task before the helper handles the failed deployment. The exception branch then sees the original ARN, reports an outside change, and sends no safe rollback.

The independent fixture returned `deploymentCircuitBreaker={enable:true,rollback:true}`, gave the baseline a migrate/seed command, and simulated ECS returning to that baseline during its waiter. The helper accepted the deployment, then left baseline task 9 active and printed `No rollback was sent`. It had registered safe rollback task 10, but never selected it.

AWS documents that the circuit breaker returns to the most recent deployment in COMPLETED state. Registering a safe task revision does not make it a completed deployment. CloudWatch rollback alarms can also trigger a rollback. [ECS circuit breaker documentation](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-circuit-breaker.html), [ECS failure detection](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-failure-detection.html).

Before a real release, fail closed on automatic rollback with an unsafe baseline, or prove that the actual completed baseline cannot run migrations or seeds. A later corrective service update cannot undo a database mutation that automatic rollback already ran. No change to service failure settings is authorized by this report.

## Final requirement status

The named service scope, preserved task settings, clean source and ancestry, ARM64 build, URLs, build-time baseline change detection, candidate startup, public checks, helper-controlled safe rollback, and inspected credential handling hold in source and fake-tool tests. The no-migrate/seed guarantee for automatic ECS rollback remains conditional on the baseline and service settings above. Runtime permission scope and the actual candidate diff were not inspected by this verifier. Root owns those checks.

No real cloud mutation ran. Fake-tool tests do not prove a live rollout, image behavior, or effective IAM/runtime permissions.

---

# C019 independent release verification

Status: The first pass found release blockers. Do not use this report as release approval.

Scope: Read the release command source and run it with fake AWS, Docker, and curl only. No cloud writes ran. The verifier did not read tickets, memory, plans, diffs, or implementation reports.

## Findings from the first source snapshot

1. High risk - rollback could run the old migrate/seed command. The helper retained the original task ARN and passed it to ECS on failure. It did not check the prior startup command. The initial fixture had command `["sh", "-c", "migrate and seed"]`, and its rollback test passed. Thus the old command would return with the old task. Require a safe prior startup path or a safe rollback task before deployment.
2. High risk - production could run an image entrypoint that the smoke check skipped. The smoke container used `--entrypoint npm`. The ECS definition only set `command` and kept an absent `entryPoint`. ECS can inherit a Docker image ENTRYPOINT in that case. The independent fake-tool probe supplied a committed Dockerfile with an ENTRYPOINT, and the helper accepted it with no ECS entryPoint override or image entrypoint inspection.
3. High risk - the prior task image was a mutable tag. Returning to its task ARN does not prove that new rollback tasks use the digest observed before deployment. Retain an immutable prior image digest for rollback, or prove and maintain immutability before using the prior definition.

The builder changed the source and fixture during this review. A final-source check is pending. The original rollback probe stopped matching the new fixture after that change; its failure is a probe setup change, not a new product defect.

## Requirement verdicts from the first pass

| Requirement | Verdict | Evidence |
| --- | --- | --- |
| Only the named Orbit app service and release repository change | Holds in helper source and fake calls | Constants fix account, region, cluster, service, and image repository. Service updates name only orbit-prod-app. |
| Preserve roles, environment, secret references, and platform | Holds for candidate task | The passing clone comparison checks the full task definition. Only app image, app command, and the Project tag change. |
| Clean committed source with deployed ancestry | Holds in tested cases | Dirty tracked files and a candidate behind the deployed commit fail. Git archive omits untracked files. |
| ARM64 and public URLs | Holds in fake-tool checks | The build has linux/arm64 and the public HTTPS/WSS build arguments. An AMD64 inspect result stops the release. Missing emulation stops before push. |
| No migrate or seed | Does not hold in first snapshot | Findings 1 and 2. |
| Catch a concurrent baseline change | Holds for tested change during build | The baseline race fixture fails before task registration. The helper also reads the baseline before the service update. ECS has no atomic expected-baseline condition here. |
| Check rollout and public health/readiness | Holds in fake-tool checks | ECS waiter and stable-state checks precede public login, health, and ready checks. A readiness failure triggers rollback. |
| Retain and use safe rollback | Does not hold in first snapshot | Findings 1 and 3. |
| Do not expose credentials in evidence | Holds in inspected paths | AWS command output is suppressed on error. ECR password uses stdin. Task payload and Docker config live under a private temporary directory. The fake private value and password do not appear in output/call arguments. |
| Effective permission scope is restricted | Not yet verified | Runtime permission configuration is outside the helper. Root must supply sanitized effective settings before the real call. |

## Commands and results

- `python3 factory-bridge/orbit-release --help` - exit 0.
- `node --test factory-bridge/test/orbit-release.test.mjs` - exit 0, 9 tests passed on the first snapshot.
- `node --test --test-name-pattern='verifier:' .factory/artifacts/verify-C019-probes.mjs` - exit 1: image entrypoint probe confirmed unsafe acceptance; rollback probe hit a fixture changed by the builder during review. Its output compared the old expected migrate/seed command with the new npm start fixture.

No real application, Docker image, AWS role, or live endpoint was exercised by this verifier. The fake tools prove command decisions and failure handling. They do not prove a real rollout or live permissions.
