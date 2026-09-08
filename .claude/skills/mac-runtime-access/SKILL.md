---
name: mac-runtime-access
description: Diagnose macOS project access or browser launch failures in Harness agent sessions.
scope: project
learned-from: C009, B015, F037, B017, C013, C014
menu: diagnose access in the affected runtime and verify the Mac package signature
---

# Mac runtime access

Test from the affected herdr server. A successful read from another terminal does not prove that the agent can read.

Use a separate probe tab. Read a harmless project file and run a harmless hook payload. Close only that tab.

Read macOS TCC attribution to identify the responsible app. The shell parent alone does not identify the app that needs Documents access.

Check the first browser error. A Mach-port registration failure can precede a cleanup error that says `kill EPERM`.

Run `codesign --verify --deep --strict` on the packaged app. Check its signing identifier against the bundle identifier. A package with the old Electron identifier and unsealed resources needs a build repair.

The package uses `scripts/sign-mac.mjs` because builder 25 needs a custom hook for certificate signing. Keep the builder's Electron entitlements. Run the package smoke check before installation.

Do not stop a shared herdr server to test a theory. Prepare the replacement app and preserve the session continuation paths first. Ask before ending existing user panes.

A valid package signature does not grant macOS privacy access. Verify file reads and browser launch again in the replacement session.

After an approved restart, open the project through the installed app. Run the probe in a new tab under that server. Read the returned pane ID instead of reusing an old one. Restore agents with their saved conversation IDs. Leave any new hook trust request to the user.

For an app-only update, keep the shared herdr servers alive. Record their PIDs, quit Harness, and confirm all installed app processes have ended. Copy and verify the replacement before moving the old app to a backup. Reopen Harness and confirm the same server PIDs still exist. A package test must stop only its own probe server.

Check the running app path before a rebuild. The open app can come from `dist/mac-arm64/Harness.app` instead of Applications. Compare the old and rebuilt `Contents/Resources/app.asar` hashes. Equal hashes mean the rebuilt app code is unchanged.

An ad hoc rebuild can change the code requirement that TCC saved. If all filesystem workers wait in open or scandir, check `/usr/bin/log` for `AUTHREQ_PROMPTING` and the macOS permission prompt. Ask the user to answer it. Do not reset privacy settings or treat the blocked reads as missing project files.

Keep one signing certificate across app updates. `HARNESS_SIGN_IDENTITY` selects its SHA-1 fingerprint; the local default uses the existing development certificate. Run `npm run check:signing` as well as the package smoke check. A repeated prompt can come from old descendants and a new app that share a bundle identifier but have different requirements. Read both responsibility paths in TCC logs. Preserve the old bundle inode. Exact legacy hashes can be tested as a migration rule, but only alternating real reads from both ancestries proves the privacy transition. Never broaden the requirement to the bundle identifier alone.

For a burst of Desktop, Downloads, Photos, and network-volume prompts, inspect the requesting PID and its actual command line. TCC may name the original agent executable after that process has execed a search tool. A root-level `find /` can cause all these prompts while searching for one skill. Stop only the identified scan, preserve the parent agent/server, and resolve the skill from known skill roots. Verify process survival and live reads. Old request IDs can still produce queued prompts after the scan ends; distinguish those from new requests.
