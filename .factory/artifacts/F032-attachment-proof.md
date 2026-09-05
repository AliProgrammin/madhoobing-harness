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
