# F032 proof: an attached file reaches the agent

Date: 2026-09-05

## The tests

Command: `node --test 'factory-bridge/test/*.test.mjs'`
Result: `# tests 46`, `# pass 46`, `# fail 0`.

Ten of them are new:

- an attached file is downloaded into the checkout and named in the typed prompt
- two files are both downloaded, and a duplicate name never overwrites the first
- a file that is not READY is left alone
- a filename cannot write outside the ticket's folder
- one failed download is reported on the ticket and the ticket still starts
- the presigned url never reaches the state file or a comment
- a file attached with a reply reaches the waiting session
- a re-route downloads the files again into the new checkout
- safeName keeps a filename inside one folder
- (the pickup test now also asserts the second cycle downloads nothing again)

The full suite `npm test` did not run: the user stopped it. The changed surface is
`factory-bridge/`, and its whole suite is green.

## The live run on the factory runner

The new code was installed on `i-0818afbc262c8dc99` and `factory-bridge` restarted, active.
`node --check` on the deployed `bridge.mjs` passed.

A scratch Orbit project `FQA` and issue `FQA-1` carry the proof, so the AIPICK inbox was never
touched and no session was typed into. A real 1x1 PNG was attached through Orbit's own Attach
file button, then read back with the two new calls:

```
project FQA
issue FQA-1
attached { id: 'cmtoczcgl00eql63sdnj5eg3j', filename: 'f032-proof.png', status: 'READY', size: 70 }
attachment.list [ { filename: 'f032-proof.png', contentType: 'image/png', status: 'READY', size: 70 } ]
downloaded { path: '/tmp/f032-860PYA/f032-proof.png', bytes: 70, isPng: true, matchesUpload: true }
PROOF-OK
```

`matchesUpload: true` means the bytes on disk are the bytes that were attached.

## The token

`attachment.list` on `AIPICK-1` answers 200, so the runner's token holds `attachments:read`.
No Orbit change was needed.

## The user's own live test, AIPICK-6, 12:38 UTC

The user filed AIPICK-6 in AIPick with one screenshot attached: "fix this i want to change from
"online" to "agentic"", plus the text ", madhoob.dev".

The bridge log:

```
{"event":"inbox-files","key":"AIPICK-6","files":[".factory/inbox/AIPICK-6/image.png"]}
{"event":"pickup","key":"AIPICK-6","codebase":"madhoobdev","session":"madhoobdev"}
```

On disk: `/home/ubuntu/projects/madhoobdev/.factory/inbox/AIPICK-6/image.png`, 13315 bytes,
`PNG image data, 167 x 59, 8-bit/color RGBA`, beside a `.gitignore` of `*`. `git status` in that
checkout does not list the folder, so the ignore works.

The agent read the picture. Its ticket C001 says: "The requester attached a screenshot of the
navbar badge: a green dot, the word ONLINE, and the theme toggle." The Orbit title names none of
those three things. The description was one image and ", madhoob.dev".

It finished at 12:44: commit `394a298` on branch `aipick-6-agentic-badge`, one line,
`<span className="sys-label">online</span>` to `agentic`. C001 is done.

It could not take its evidence screenshot: Playwright has no chrome on the runner. It reported
that `npx playwright install chrome` is the fix. That is a runner gap, not a bridge gap.

## The blind review, and the fixes after it

The review passed all twelve conditions and found nine defects. All nine are fixed in commit
`0c7ad7f`, with eight new tests. The severe one: `syncInbox` wrote a stub into `state.issues`
before the pickup finished, and `pickUp` reads that map to decide an issue is already known, so a
tmux failure in that window lost the ticket for ever. The file record now lives in `state.inbox`.

Tests after the fixes: 54 pass, 0 fail. The fixed code is live on the runner, service restarted
12:47:51 UTC, `node --check` green.
