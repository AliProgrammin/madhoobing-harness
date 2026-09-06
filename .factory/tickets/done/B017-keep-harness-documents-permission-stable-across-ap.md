---
id: B017
title: Keep Harness Documents permission stable across app builds
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 01a0774a-ffff-7d32-acf1-b08bdabc57a6
---

## Goal

Stop recurring Documents prompts caused by changing ad hoc app signatures and concurrent old/new Harness responsibility paths.

## Done when

- [x] Packaged builds use a stable certificate-backed identity and fail instead of silently using ad hoc signing.
- [x] Two changed signed builds satisfy the same designated requirement and strict signature verification.
- [x] The packaged Source Control and app smoke checks pass.
- [x] Installed Harness reads the selected project and repeated reads do not produce repeated Documents prompts, or the remaining OS/user transition is recorded with evidence.
- [x] Existing herdr sessions stay alive; Harness is closed before replacement.

## Plan

Use the existing local RecordBox Dev Signing certificate for this machine's Harness builds, selectable through HARNESS_SIGN_IDENTITY. Keep Electron entitlements, hardened runtime, and the Harness bundle identifier. Do not change TCC databases or grant Full Disk Access. Check old process attribution before installing. The root designated requirement also accepts two exact prior local app hashes, constrained by the Harness identifier, for a controlled transition. The old responsible bundle is left unchanged. A single approval may be needed when the app changes from ad hoc to certificate signing. Preserve agent sessions and record any transition that cannot be completed without them.

## Reproduction

The installed app designated requirement is a content hash. TCC logs attribute active Claude PID724 to the previous Harness backup while the current window has a different hash. Both share dev.madhoob.harness. User supplied a repeated Documents prompt screenshot.

## Evidence from this run

- Installed original F037 ancestor requirement: `b5102e471f7fb958dc626bb1f5f3deaff22678e0`. Its path is `~/Library/Caches/Harness-recovery/F037/Harness.app`. TCC logs attribute Claude PID724 and its children to this path.
- Previous installed requirement: `e935b3e5e06e2c462e4de5a843e45ab56a52d7f2`. Preserved at `~/Library/Caches/Harness-recovery/B017/previous-installed.app`.
- Both exact builds passed `codesign --verify --deep --strict -R` against the new requirement. New signed builds use the existing local RecordBox Dev Signing certificate, SHA-1 `71C6D779AB20622894E4659D72AB96C30EE33A1C`.
- No TCC database was edited. No permission reset or Full Disk Access grant occurred. The legacy ancestor inode was not changed. An unused signed copy was discarded.
- `npm run check:signing` passed four checks: changed builds share a requirement; strict nested signatures pass; an unlisted ad hoc copy with the same identifier is rejected; ad hoc signer configuration is refused.
- `npm run check:packaged` passed 14 checks. Packaged `npm run check:source-control` passed 15 checks.
- The first signing-check attempt failed with `invalid requirement specification`; the inline test expression needed an `=` prefix. It was corrected and the complete check passed.
- The stable build is installed. All 13 original herdr server PIDs remained alive. The new Documents approval prompt is pending. A separate old-server probe could not finish before that approval; it was closed without touching user panes. Alternating actual Documents reads are not yet proved.

## Sources

Apple TN3127 describes ad hoc identity and privacy sharing: https://developer.apple.com/documentation/technotes/tn3127-inside-code-signing-requirements
Apple requirement language defines exact code hash matching: https://developer.apple.com/library/archive/documentation/Security/Conceptual/CodeSigningGuide/RequirementLang/RequirementLang.html

## Checks

- 2026-09-06 green: npx electron-builder --mac --dir - exit 0, npm run check:signing - 4 passed, npm run check:packaged - 14 passed, HARNESS_PACKAGE=dist/mac-arm64/Harness.app/Contents/MacOS/Harness npm run check:source-control - 15 passed, codesign --verify --deep --strict -R with the new requirement against both legacy builds - exit 0
- 2026-09-06 green: Live old-ancestry Documents probe - shell and Python reads return 22765 bytes, Final process and OS dialog check - exit 0, Claude/server alive and no permission dialog

## Commits

- b9f3e44 B017 keep the Mac signing identity stable across builds
- b4cab1b B017 record the installed repair and final permission check
- 888577e B017 trace network prompts to the root skill scan and verify recovery

## Evidence

- 2026-09-06 .factory/artifacts/verify-B017.md
- 2026-09-06 .factory/artifacts/B017-network-trigger.md - Actual offending command, targeted stop, and live Documents reads
- 2026-09-06 .factory/artifacts/verify-network-permission.md - Independent network prompt and session verification

## Network-volume follow-up

User reported a NetworkVolumes prompt after the Documents repair. Actual trigger was an agent's root-level `find /` for media-use, running as bfs PID98088. Only that scan was terminated. The old agent and server remained alive. Known skill path was confirmed and Agentic-lab D090 records bounded discovery. No permission grant or app reinstall occurred. See B017-network-trigger.md and verify-network-permission.md for the independent observation window and queued-request distinction.

Two actual Documents reads under the old herdr ancestry returned22765 bytes. The app showed live project data. The probe was removed. The exact broad scan is stopped; this does not make other protected resource classes automatically authorized.
