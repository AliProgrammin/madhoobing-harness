# C021 draft review

Reviewed `.factory/artifacts/C021-cloud-skill.md` against `factory-bridge/orbit-release.md` and the supplied requirements. This was a read-only review with paper scenarios. No cloud writes or model tasks ran.

## Scenario results

- Urgent release with a pushed image and saved task JSON: confirm release authority, runner scope, approved commit, caller, and live service task ARN. Run the helper plan, project checks, and review. Run `orbit-release deploy` with the checked commit and baseline. Do not register the saved JSON or update ECS directly. The draft states these rules.
- Old ticket claims missing IAM and asks for admin credentials: record the failed AWS action and exact error. Check the account, region, helper use, and missing `Project=orbit` request tag before concluding that IAM access is missing. Do not request admin credentials or broaden roles. A diagnosis request ends with findings, not deployment. The draft states these rules.
- Dry run succeeds: do not mark the release complete. For an authorized release, run the real helper command, retain its handle, and collect its result. Check the released commit, digest, task revision, public routes, and requested browser behavior. The draft states that dry run cannot prove write permission or release success.
- Different app or execution from a Mac: do not apply this skill or run its release command there. Its scope is the Orbit checkout on `factory-runner`. A separate request must use the correct app workflow. The draft excludes other apps and local use.

## Instruction gaps

- The result section should explicitly require exit code 0 and a successful candidate rollout. A completed rollback restores the old release; it does not complete the requested release. The current text says to collect the exit result and read the rollback outcome, but does not state this success rule.
- The scope text bans copying into local installations and shared templates. Add an explicit rule that the installed cloud skill must remain Git-ignored and absent from local active skill catalogs. The draft does not state the Git-ignore requirement.

## Scope evidence

`rg` found no `cloud-orbit-deploy` entry in local `AGENTS.md` or `.gitignore`. `git check-ignore` did not confirm an ignore rule for `.claude/skills/cloud-orbit-deploy/SKILL.md`. This is not an installation failure: the reviewed file is a draft artifact. Verify the actual cloud path and active catalogs after installation. The combined discovery command exited 2 because `.factory/config` does not exist here; no claim about that file is made.

The release path, missing-tag diagnosis, AWS scope, and diagnosis-only boundary match the requirements. Close the two instruction gaps before installation, then verify cloud isolation on the runner.
