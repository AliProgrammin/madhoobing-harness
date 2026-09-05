# F031 evidence attachment checks

The user chose native Orbit attachments through the existing upload UI. Orbit application code and schema were not changed.

## Green checks

- `npm test`: 297 passed, exit 0. The full run began before the last review fixes. The final focused bridge and evidence checks below cover those fixes.

- `node --test factory-bridge/test/*.test.mjs`: 37 passed, exit 0.
- `node --test --test-name-pattern='evidence|artifact' madhoob-harness/test/factory.test.mjs`: 9 passed, exit 0.
- `node --test factory-bridge/test/browser-proof.mjs`: 1 passed, exit 0. A real Chromium browser selected a file, sent its bytes, confirmed READY, recovered without duplicate upload, handled rejection and expired login, and kept the persistent browser open. This was a local fixture, not Orbit.
- `node madhoobing-harness-ui/scripts/embed-harness.mjs`: exit 0. The bundled CLI carries the filename parser fix.
- `git diff --check`: exit 0.
- Independent source review: no open findings after the directory race, comment failure, missing key, and filename-space fixes.
- Runner browser service: active. CDP and noVNC listen on loopback only. Chromium sandbox remains enabled. The login view returns HTTP 200.
- Runner deployed bridge: dependency install and syntax checks exited 0. Source files match the checked local bundle. Both factory-bridge and factory-evidence-browser are active. The bridge started with AIPICK and the existing three codebases. Its evidence queue is ready.

## Earlier live wait (resolved)

The browser session check returned HTTP 200 with factorySignedIn false. The user must sign in as Factory in the runner browser. Then upload one real PNG to an AIPick proof issue, open it in Orbit, and repeat the upload to prove deduplication. Do not call the feature complete before that proof.

Video has a MIME mapping, but the inspected Orbit allowlist rejects MP4 and WebM. Images and reports are supported by that source; deployed acceptance still needs the live proof.

The first staged whitespace check reported `milestone: ` as trailing whitespace in the new ticket. The space was removed. The final staged check passed.

## Live proof passed

On 2026-09-05 the persistent runner browser confirmed factory@orbit.app signed in as Factory. The deployed uploader attached an actual screenshot through Orbit's Attach file button on AIPICK-5.

- Issue: https://d34gensxckzcy7.cloudfront.net/issues/AIPICK-5
- Attachment: cmto0687i00eplb3t5kiadhez
- Filename: F031-F031-Orbit-proof-9a24914fe8d24ef4e05bb040.png
- Status: READY. Uploader: Factory.
- A fresh uploader instance returned the same attachment ID. The issue still had one matching attachment.
- The Factory browser session fetched the native raw attachment endpoint. HTTP 200. The downloaded SHA-256 matched the source file.
- The proof issue was created in In Review to avoid dispatching codebase work, then moved to Done after passing.
- The browser now shows AIPICK-5. No Orbit application or schema changes were made.

The live proof script exited 0 through AWS SSM command 24b37ae1-07e8-4413-982d-bb4dc5355fd5. The bridge's API token remains separate from this browser login; changing its comment identity is still F026 work.
