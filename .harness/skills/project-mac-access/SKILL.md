---
name: project-mac-access
description: Find out why macOS stops an agent in the Harness terminal - a permission window that returns, files that cannot be read, a browser that does not start, or a terminal in the wrong folder.
---

# macOS access and the terminal

Test from the herdr server that has the fault. A read that works in another terminal proves nothing, because macOS gives the permission to the app at the top of the process tree. Open a new tab for the test, and close only that tab.

## A permission window comes, or a read hangs

1. Look for the program that asks: `/usr/bin/log show --last 10m --predicate 'subsystem == "com.apple.TCC"'` and the line with `AUTHREQ_PROMPTING`. Read the real command line of that process id. macOS can show the name of an agent when a search tool asks.
2. Many windows at one time (Desktop, Downloads, Photos, network disks) come from a search of the full disk, for example `find /`. Stop only that search.
3. A window that returns after each update means that the signature changed. Keep one certificate for all builds (`HARNESS_SIGN_IDENTITY`) and run `npm run check:signing`. Never reset the privacy settings, and never accept each app with the same bundle name.
4. The user answers the window. An agent does not.

## The browser of an agent does not start

Read the first error. A Mach port that cannot register comes before the later `kill EPERM`. Compare with `codesign --verify --deep --strict` on the packed app.

## A terminal opens in the wrong folder

1. Read the pane list of the named herdr session, and compare the folder of each pane with the project.
2. The start folder of the client does not change a session that herdr brought back. Select or make the workspace of the project through its own socket.
3. Pane numbers repeat between two servers, so always give the session name with the number.
4. Do not type `cd` into a pane that can hold an agent or an unfinished command. Leave a session alone when you do not know its project.

Never stop a herdr server to test an idea. The sessions of the user are in it.
