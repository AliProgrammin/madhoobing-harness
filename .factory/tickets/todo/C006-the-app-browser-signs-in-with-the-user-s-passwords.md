---
id: C006
title: the app browser signs in with the user's passwords
milestone: M7
blocked-by: []
waiting-on:
owner: agent
---

## Goal

A person can sign in to sites inside the app browser with their own passwords, without typing them from another window.

## Done when

- [ ] The user chose one of the researched options and the choice is in `.factory/memory.md`.
- [ ] Sign-ins persist across app restarts: a site signed into today is still signed in tomorrow, proved in the running app.
- [ ] If the chosen option is a password manager extension, it loads in the app browser, its popup or fill action works on a login form, and the vault stays locked until the user unlocks it.
- [ ] The credential material is never written to a project file or a log, checked by grep after a sign-in.

## Notes

The user's words: can I install an extension like Bitwarden in the app browser so I can log in with my passwords. Facts: Electron loads only unpacked extensions with a subset of the Chrome APIs and knows nothing of popups or browser actions, so the Bitwarden UI cannot run as is. The `electron-chrome-extensions` package adds tabs, popups and browser actions and is the way to try the real extension. The app browser already uses a persistent partition, `persist:harness-preview`, so cookie-based sign-ins already survive restarts once the view keeps that partition. Options to put to the user: keep persistent sign-in only, add the Bitwarden extension through `electron-chrome-extensions`, or fill from the Bitwarden CLI.

