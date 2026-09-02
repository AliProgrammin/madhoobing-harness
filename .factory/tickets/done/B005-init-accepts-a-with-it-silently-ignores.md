---
id: B005
title: init accepts a --with it silently ignores
milestone: 
blocked-by: []
waiting-on:
---

## Goal

Every skill `--with` names is installed, or init says plainly that it was not.

## Done when

- [ ] `init . --with a --with b` installs both, or refuses and says why. It must not install only
      the last one and report success.
- [ ] `init . --with not-a-real-skill` does not report `status: ok` with nothing said. An unknown
      name is named back.
- [ ] The comma form and the repeated-flag form agree.
- [ ] A test covers the repeated flag and the unknown name.
- [ ] `npm test` green.

## Notes

Found on 2026-09-01 by B002's blind verification, while probing the same class of defect B002
fixed: a report that does not match what happened.

Measured, both on a fresh repository:

- `init . --with unslop --with review-gates --json` returns `status: ok` and installs only
  `review-gates`. `unslop` is absent from the disk and from both the `added` and `skipped` lists.
  Nothing is said. The comma form `--with unslop,review-gates` works correctly, so a user who
  writes the flag twice gets a silent partial install.
- `init . --with nope-not-a-skill` returns exit 0 and `status: ok`. A skill that does not exist
  produces a success report.

Both are the same shape as B002: the command reports an outcome that did not happen. A silently
ignored request is worse than a refused one, because the user believes the request landed.

## Commits

- 650099d B005: --with installs every skill it names, or refuses and says which

## Checks

- 2026-09-02 green: npm test (232 pass); create --with unslop --with review-gates installs both; create --with typo refuses with no-such-skill and writes nothing
