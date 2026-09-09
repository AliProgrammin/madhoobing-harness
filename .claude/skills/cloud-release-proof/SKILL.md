---
name: cloud-release-proof
description: Verify cloud-runner releases against the live image and collect deployment and restore proof. Use for an authorized cloud deployment trial, not for ordinary local edits.
scope: project
learned-from: C016, B023, C019
menu: compare cloud source with the live release and collect proof before restoring it
---

# Cloud release proof

Read the active ECS service task definition and image before choosing a source branch.
Compare the task's `runtimePlatform` and the image manifest architecture with the runner
before building. Orbit production can be ARM64 while the runner is x86. A successful
local build and smoke test do not make an amd64 image usable by an ARM64 task.
The runner checkout can be older than production. An image tag is a lead, not proof by
itself: compare the referenced commit, source diff, and any build identifier the service
returns. For a small trial, use a separate worktree at the deployed commit. Do not ship
the runner's unrelated or older code with the trial.

Read the image startup command. Orbit's default command runs migrations and seed code.
For an approved title-only trial that must not write data, clone the existing app task
definition and set `entryPoint` to `["npm"]` and `command` to `["run", "start"]`. Preserve its other settings and
secret references without printing their values. Record the original image and service
revision. Check that no other deployment replaced the baseline before updating it.

A successful `ccw -p` exit can mean that the agent stopped while a build was running.
Read its final response. Collect the existing job and its exit result. A child cancelled
by session teardown is a failed build, not a completed release. Resume the same session
and wait for the job; start a replacement only after confirming the old job ended.

Use real build and runtime checks before release. Verify the public title, health,
readiness, image digest, and ECS rollout after release. A page screenshot alone does not
prove which image is running. If the user requests a restore, complete it and verify it
before ending the task.

For address-bar proof without moving the user's mouse, run headed Chromium on the
runner's separate Xvfb display and capture that display. Do not draw a URL over the
image. Use a fresh browser profile and close only the browser and display this job owns.

Deployment permission is not a data-isolation boundary. Code deployed with the app's
roles can use the app's access. Keep the approved diff small and inspect the full task
definition change. Check inherited IAM policies as well as new ones; a narrower allow
does not cancel a broader existing allow. Report broader shared-runner findings without
silently removing access used by other projects.

For a repeat Orbit app release, use the installed `orbit-release` command with the source
commit and expected baseline task. Run its dry check first. It uses the runner's existing
permissions. A stable task with a fixed image digest lets the command identify the baseline
without permission to list running tasks. Do not broaden IAM to work around a CLI assumption.

Automatic ECS rollback returns to the last completed deployment. Registering a safe rollback
task alone does not change that target. First make the current deployment use a fixed digest
and the explicit npm startup, then let it reach completed state. Keep the same image and all
other task settings during this preparation.

Give interactive projects the exact release command in their local Claude allow list.
Account access and agent tool permission are separate checks. Prove the path in the affected
Claude runtime; an SSM command alone does not prove that an interactive agent can deploy.
