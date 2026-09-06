---
name: mac-runtime-access
description: Diagnose macOS project access or browser launch failures in Harness agent sessions.
scope: project
learned-from: C009, B015
menu: diagnose access in the affected runtime and verify the Mac package signature
---

# Mac runtime access

Test from the affected herdr server. A successful read from another terminal does not prove that the agent can read.

Use a separate probe tab. Read a harmless project file and run a harmless hook payload. Close only that tab.

Read macOS TCC attribution to identify the responsible app. The shell parent alone does not identify the app that needs Documents access.

Check the first browser error. A Mach-port registration failure can precede a cleanup error that says `kill EPERM`.

Run `codesign --verify --deep --strict` on the packaged app. Check its signing identifier against the bundle identifier. A package with the old Electron identifier and unsealed resources needs a build repair.

The package uses `scripts/sign-mac.mjs` because builder 25 needs a custom hook for local ad hoc signing. Keep the builder's Electron entitlements. Run the package smoke check before installation.

Do not stop a shared herdr server to test a theory. Prepare the replacement app and preserve the session continuation paths first. Ask before ending existing user panes.

A valid package signature does not grant macOS privacy access. Verify file reads and browser launch again in the replacement session.

After an approved restart, open the project through the installed app. Run the probe in a new tab under that server. Read the returned pane ID instead of reusing an old one. Restore agents with their saved conversation IDs. Leave any new hook trust request to the user.
