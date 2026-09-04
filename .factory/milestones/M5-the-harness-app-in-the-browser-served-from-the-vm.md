---
id: M5
title: The Harness app in the browser, served from the VM
requires: [F018, F019, F020, F021, F022, F023]
---

## Goal

The Harness app the user runs on the Mac opens as a web page served from the VM: the same board,
files, artifacts, browser tab and live agent terminal, for every project in one fixed folder on
the VM, behind one https link with a login and nothing else for the user to run.

## Ships when

- [ ] The user opens one https link on any device, signs in once, and sees the Harness app with
      the TODO project: its board, files, artifacts, and the live terminal of the session the
      bridge drives.
- [ ] Projects come from `/home/ubuntu/projects` on the VM. The user never sees a folder dialog
      or a VM path. A new project is created there or cloned there from a URL, in the app.
- [ ] Nothing on the VM is reachable from the internet except through that link, and the link
      refuses every request without a session.
- [ ] The Mac desktop app still works exactly as before.
- [ ] Verified blind at the end, from the link, on a phone-sized and a desktop-sized window.
