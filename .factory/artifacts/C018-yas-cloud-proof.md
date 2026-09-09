# yas cloud proof

- A fresh interactive Bash shell resolves `ccp` to its existing personal Claude alias.
- The same shell resolves `ccw` and `yas` to their separate launchers in `/usr/local/bin`.
- `ccw auth status` remains logged in to the Team account.
- `yas auth status` reports logged out, as expected before Ali signs in.
- The yas profile directory is owned by ubuntu with mode 700.
- Three isolated launcher tests prove argument forwarding, token environment cleanup, exit-code forwarding, and separate profile paths.

Ali can sign in with `yas auth login` from a cloud terminal. No account credential file was read or changed during this proof.
