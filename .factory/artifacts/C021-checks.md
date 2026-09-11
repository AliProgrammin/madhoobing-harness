# Cloud-only deployment skill

Installed only in `/home/ubuntu/projects/orbit` on factory-runner:

- `.claude/skills/cloud-orbit-deploy/SKILL.md`
- `.claude/rules/cloud-orbit-deploy.md`

Both paths are ignored through that checkout's `.git/info/exclude`. No shared `.gitignore`
or tracked Orbit file changed. The cloud checkout remains clean. No local active skill was installed.
The local C021 artifact is a review copy, not an active skill or template.

## Checks

- `node --test factory-bridge/test/orbit-release.test.mjs`: exit 0, 16 tests passed.
- `node .claude/skills/simple-english/lint.mjs --type procedural .factory/artifacts/C021-cloud-skill.md`: exit 0 after wording edits.
- `git diff --check`: exit 0.
- Remote `git check-ignore` returned both installed paths. `git status --porcelain` was empty.
- Local checks found no cloud-orbit-deploy skill in project, Claude, Codex, or shared agent skill catalogs.
- A fresh `ccw` session with tools disabled and no session persistence exited 0. It identified
  `cloud-orbit-deploy` and `orbit-release` from loaded instructions. It stated that diagnosis does not authorize deployment.
- SSM check: `444c9aba-7a9a-492f-ab3b-bf189fd23fe7`, Success.
- Installed skill SHA-256: `163a1d58caae3817127b64718831841d754fe6589f9ee510958594dd45d48c82`.

## Review

The baseline was the user's failed raw registration attempt with a missing Project tag.
The independent review tested urgent release, old IAM guidance, dry-run-only completion,
and wrong-project scope. It requested explicit Git-ignore and successful-rollout rules.
The final skill includes both. A rollback explicitly means the candidate release failed.

The discovery check is not a full deployment test. No release, IAM change, account edit,
project removal, or user-session restart occurred.

## Pattern for future projects

After each cloud project's release command and access are set up, give it a project-specific,
Git-ignored skill and startup rule. Do not install Orbit's command for another project.
