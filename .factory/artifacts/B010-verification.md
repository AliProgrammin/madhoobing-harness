# B010 checks

The source fix is local. The current project and the app's embedded harness carry version 12. Other project checkouts and running cloud agents were not updated.

## Checks already passed

- The focused agreement and template tests passed: 4 tests, exit 0.
- The corrected migration checks passed: 2 tests, exit 0.
- `node madhoob-harness/test/template-lock.mjs` exited 0.
- `node madhoobing-harness-ui/scripts/embed-harness.mjs` exited 0.
- `node madhoob-harness/bin/factory.mjs update . --json` exited 0 and updated the local CLI to version 12.
- A later dry run returned updated false and already-current for the agreement, CLI, skills, and hooks.
- `git diff --check` exited 0.
- Independent source review passed after the Stop hook wording was aligned. Three completion scenarios were reviewed. This is not a live end-to-end model reliability score.

## Failure fixed in this pass

The first full test run passed 299 of 300 tests. Its failing old-cloud migration case reported:

```text
expected: refreshed
actual: kept-yours
the prior hash is listed, so the old agreement is recognised as ours
```

That test built an old agreement by deleting the cloud paragraph from the current template. After unrelated template sections changed, the constructed text was no shipped version. It now uses the captured version 11 fixture before removing that paragraph. The same focused test passes. No extra fake shipped hash was added to hide the failure.

## Existing update warning

The local updater reports old references to the retired secrets skill in memory, tests, and the app's own vendored CLI and check script. This pre-existing warning does not block version 12. Those unrelated references were not changed.

The second full run also passed 299 of 300 tests. The remaining assertion expected `/handing control back|hand control back/i` in the budget notice. The notice now tells the agent to collect owned jobs. The test was updated to check the new notice and still require that it is emitted only once.

## Final result

`npm test` passed all 300 tests, exit 0, after the final fixes. `git diff --check` passed. The source review has no open findings. The final suite includes creation, updates, hook behavior, and bridge tests.
