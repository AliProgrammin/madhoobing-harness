# C020 independent verification

Verdict: PASS for the launcher requirements. Yas needs account sign-in before model use.

The check used the source entry points, the declared tests, and the installed cloud commands.
The check did not use tickets, plans, diffs, settings files, credentials, or prior agent evidence.

## Requirement results

- Fresh launch selects bypass mode: PASS. Each launcher passes `--dangerously-skip-permissions` as the first Claude argument. The stub tests check this for empty arguments, resume, auth status, and help. Installed Claude help defines this flag as `Bypass all permission checks.`
- Profiles remain correct: PASS. Tests check that `ccw` selects `.claude-work`, `yas` selects `.claude-yas`, and `ccp` preserves its inherited Claude environment. The account wrappers clear the three token overrides. The personal wrapper preserves them.
- Working directory, arguments, and exit codes remain correct: PASS. Six tests pass. They check the working directory, arguments with spaces, empty arguments, literal shell text, and exit code 37.
- Auth commands work: PASS. All installed wrappers return valid auth status JSON. `ccw` and `ccp` report `loggedIn=True` and exit 0. `yas` reports `loggedIn=False` and exits 1. This is a signed-out profile, not an argument parser error.
- Source and installation match: PASS. SHA-256 values match for all three launchers.
- Existing sessions remain untouched: PASS within this check. No command targeted an existing session. No model task ran. No credential, IAM, application, or settings change was made by the verifier.

## Commands and evidence

`node --test factory-bridge/test/yas.test.mjs` exited 0: 6 tests passed, 0 failed.

Local `shasum -a 256` and remote `sha256sum` returned these same values:

```text
ccw 1fa0a98951bdb0237ac67fff9b472d30931b46fac12a5ab43d352f991378f855
ccp a427d0bd2b3ee931ea49757af7e3b67b54c543410ffa1be225d9464a870ae0ff
yas 2266bd5b5c58c82bdf041981e0ef3629de2aca7732dc91ac1724dce25748fe1d
```

AWS SSM command `da853add-5894-4693-8cf1-7654bd18e5f5` succeeded with response code 0.
It checked installed hashes, versions, help, and auth exit codes on `i-0818afbc262c8dc99` in `us-east-1`.
Each installed launcher returned `2.1.267 (Claude Code)` for `--version` as user `ubuntu`.

AWS SSM command `c117f89f-7f5d-4d71-9748-25a5677f0ee8` succeeded with response code 0.
It parsed auth status in memory and printed only the login boolean and exit code.
It printed no account data.

## Scope limit and restart guidance

The check covers the invocation flag and real CLI acceptance. It does not run a model task or inspect a live permission prompt.
An existing Claude process does not reload its launcher. Exit it, then start `ccw`, `ccp`, or `yas` again.
Use the same launcher to retain the profile. If you need the prior conversation, use `--resume`.
The Yas profile needs sign-in. To use that account, run `yas auth login`.
