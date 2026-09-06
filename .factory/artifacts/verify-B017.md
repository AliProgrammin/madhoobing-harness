# B017 independent verification

## Final signing revision

This section supersedes the certificate-only requirement recorded below. The final app has this requirement:

```text
designated => identifier "dev.madhoob.harness" and (certificate leaf = H"71c6d779ab20622894e4659d72ab96c30ee33a1c" or cdhash H"b5102e471f7fb958dc626bb1f5f3deaff22678e0" or cdhash H"e935b3e5e06e2c462e4de5a843e45ab56a52d7f2")
```

`npm run check:signing` ran again after this change and exited 0. All three PASS lines below still apply. The certificate override now accepts only a 40-digit hexadecimal fingerprint. The custom requirement applies to the root app; nested code retains the signing library's normal requirements.

The grouping constrains every branch to the Harness identifier. Each legacy branch names one exact CodeDirectory hash. It does not accept arbitrary ad hoc signatures. An independent scratch probe copied `/bin/echo`, signed the copy ad hoc with the Harness identifier, and tested it against the shipped requirement. The probe exited 0 after checking that `codesign` rejected the copy with `test-requirement: code failed to satisfy specified code requirement(s)`. It also checked that a certificate-name override was rejected before signing. The first probe run failed only because its assertion expected different wording from `codesign`; the corrected probe passed. The scratch files were removed.

No security blocker was found in the requirement expression. The compatibility branches expand trust to two historical builds. Those exact builds remain eligible for any grant tied to this requirement while the branches remain. A code or sealed resource change cannot retain that valid code identity. This does not mean that the historical builds are free of defects, or that they should remain trusted forever. Remove their compatibility only through an explicit migration decision; removal changes the stored requirement and can itself require an OS transition.

The verifier did not independently establish that these hashes belong to the two intended old app versions. That provenance and the behavior of existing herdr process ancestry need root evidence. The signer comment says the new grant covers existing sessions. The code requirement alone does not prove that claim. macOS access must be checked separately, and a remaining transition must be reported honestly.

Test coverage limit: the repository signing check confirms stable requirements after a changed build and rejects `-`. It does not assert the exact legacy allowlist or reject an unrelated ad hoc sample. The verifier supplied the negative check above for this revision.

## Scope

Check stable package signing and the app replacement requirements. The verifier read source files and the packaged app. The verifier did not read tickets or plans, change the installed app, change permissions, or stop live sessions.

## Holds: stable certificate signing

`npm run check:signing` exited 0 in `madhoobing-harness-ui`.

Output:

```text
PASS changed builds satisfy the same certificate-backed Harness requirement
PASS original and changed bundles pass strict nested signature verification
PASS ad hoc signing is refused
```

The check copied the built app, changed a resource, signed the copy, and compared its designated requirement with the original. It checked both nested signatures with `codesign --verify --deep --strict`. It checked the changed copy against the original requirement with `-R`.

`codesign -d -r- dist/mac-arm64/Harness.app` exited 0:

```text
designated => identifier "dev.madhoob.harness" and certificate leaf = H"71c6d779ab20622894e4659d72ab96c30ee33a1c"
```

`codesign --display --verbose=4 dist/mac-arm64/Harness.app` exited 0. It reported `Authority=RecordBox Dev Signing`, `flags=0x10000(runtime)`, and `Identifier=dev.madhoob.harness`.

## Holds by source review: signing failure does not fall back

`package.json` sets the macOS custom signer to `scripts/sign-mac.mjs`. That signer selects a fixed certificate fingerprint unless `HARNESS_SIGN_IDENTITY` sets an explicit replacement. It rejects `-`, awaits `signAsync`, and has no fallback or error suppression. The installed signing library passes this identity directly to `codesign`. A missing certificate therefore fails the signing command. This missing-certificate case was checked in source, not by removing or changing a keychain identity.

The default `dist` script runs signing verification and packaged smoke checks after electron-builder. `dist:all` also uses the configured signer but does not run those checks.

## Needs root evidence: packaged smoke and Source Control

The root agent owns these command runs. This verifier did not launch another test app while those checks were active. Source inspection confirms that the packaged smoke check verifies nested signatures and the bundle identifier before launch. It then checks project reads, the embedded CLI, terminal binding, herdr output, shipped skills, scaffold output, and console errors.

Source Control accepts `HARNESS_PACKAGE` as the executable path. Its final evidence must show that this variable selected the packaged executable and that the command exited 0.

## Needs root evidence: installed app and live sessions

The verifier did not replace the installed app or alter its privacy grants. A passing signing check does not prove that macOS has accepted the new identity for Documents access.

The root agent must record either repeated selected-project reads without recurring prompts, or the remaining OS/user transition. It must also record that the app process stopped before replacement and that existing herdr sessions survived. Closing a window alone is insufficient: `src/main/index.ts` leaves the normal macOS app process alive after `window-all-closed`. That handler calls `terminal.detachAll()` and does not request app exit on macOS outside E2E mode.

## Result

No defect found in stable signing. The signing checks are green. Full completion remains conditional on the root agent's packaged test and installed transition evidence above. The verifier made no claim that the Documents prompt is resolved on the installed app.
