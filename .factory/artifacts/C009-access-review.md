# Claude access and Harness package review

The current file probe passes inside the same herdr server as the affected Claude session. The browser probe still fails there.

## Access evidence

- Agentic-lab Claude PID 2820 runs below zsh PID 5087 and herdr PID 5086.
- macOS TCC attributes herdr access to `/Applications/Harness.app`, bundle ID `dev.madhoob.harness`.
- At 18:15:02 on September 6, the log returns authValue=2 for Documents access. It returns authValue=0 for Full Disk Access.
- A temporary shell in that same herdr server reads AGENTS.md, the stop engine, the reminder, and the Impeccable hook. The cloud guard exits 0.
- Eight factory hook files pass `node --check`. Both Bash guards accept a harmless `pwd` payload and exit 0.
- Impeccable comes from `.claude/settings.local.json`. It is not an unknown hook.
- The old transcript proves file reads failed. It does not prove that macOS revoked every permission or that the keychain prompt caused the failure.

## Browser evidence

The same Chromium binary passes a headless page probe from the current Codex shell. It fails from a new shell under the existing Agentic-lab herdr server.

The first fatal error is:

```
bootstrap_check_in org.chromium.Chromium.MachPortRendezvousServer.76771: unknown error code (141)
```

`kill EPERM` follows during cleanup. It is not the first failure. This isolates the failure to the existing server context, but does not establish its exact OS cause. The temporary probe tab was closed. No user pane was stopped.

The first browser probe used `require("playwright")` in Agentic-lab and failed with `MODULE_NOT_FOUND`. The corrected probe used the installed Harness Playwright package. Two output-wait commands timed out because their selected snapshots did not contain the match. The final pane output is the evidence.

## Package repair

The installed Harness app fails `codesign --verify --deep --strict`:

```
code has no resources but signature indicates they must be present
```

Its signature identifier is `Electron`. The package configuration explicitly disabled signing. The repaired build uses the supported builder signing hook and signs the full bundle locally. The new signature has identifier `dev.madhoob.harness`, sealed resources, and the Electron runtime entitlements.

The package smoke check now rejects invalid signatures before launch. Its cleanup closes only its own app and unique test session. The old check used a broad kill command that also matched an installed Harness app.

Verified app: `madhoobing-harness-ui/dist/mac-arm64/Harness.app`. The installed app was not replaced. This build fixes bundle integrity. It does not prove that the old access failure came from the signature.

## Checks

All commands below exited 0 in `madhoobing-harness-ui`:

- `npm run build`
- `npm run typecheck`
- `npx electron-builder --mac --dir`
- `codesign --verify --deep --strict dist/mac-arm64/Harness.app`
- `npm run check:packaged` - 14 checks passed.
- `npm test` - 13 files and 68 tests passed.

`git diff --check` passed at the repository root. The root review read the change against C009 requirements. No Agentic-lab product test ran locally and no staging state changed.

## Latest fixes and the Batelco goal

Harness B014 reduces artifact list and grid work at thousands of files. Its saved measurements show small visible row sets and no viewer redraw during unrelated file writes. Its record names an existing update-check viewport failure. That failure is outside this repair.

Agentic-lab F077-F080 keep Sure Studio, preserve campaigns, improve previews, hide technical files, and add a resize divider. F081 shares the studio setup while keeping each account's campaigns, history, and files private. Saved release proof names image `e801d42ce841`, 329 final access assertions, 217 independent assertions, and 68 preserved original files. These are saved results, not a new staging test in this session.

B129 remains unfinished. Current code permits other host gateway ports and trusts existing networks after reading only their gateway. Its blind review proves access to a non-proxy host listener. It does not directly test the staging Docker API. Do not treat B129 as verified isolation.

The intended result remains a second, Batelco system on staging, with both the Instagram reference reel and the generated reel visible inside it. Each iteration needs a fresh unbiased marketing reviewer under D088. Keep the attempts, failures, changes, and ratings. The reviewed records contain no completed Batelco reel pair.

## Next action

B015 records the remaining runtime recovery. Replace the installed app with the verified build and restart only the affected project server after the user agrees to end its existing panes. Recheck file reads, hook execution, and Chromium in the replacement session. If macOS requests access, grant Documents access to Harness. A markdown instruction cannot grant that access.

Apple documents app-specific file access at https://support.apple.com/en-lamr/guide/mac-help/mchld5a35146/mac.
