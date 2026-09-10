# The yas Claude profile

`yas` starts Claude with its own account profile at `~/.claude-yas`.
The launcher sets private directory permissions and removes inherited account token overrides.
It keeps the current project folder and passes each argument to Claude.
All three cloud launchers select bypass-permissions mode, not auto mode.
`ccw` keeps the work profile at `~/.claude-work`. `ccp` keeps the current Claude environment,
which uses the personal profile in a normal cloud shell. No launcher copies login credentials.
Bypass mode removes routine permission prompts. It does not grant new service access.

## Install on the cloud runner

Run this command from the repository folder:

```sh
sudo install -m 0755 factory-bridge/yas /usr/local/bin/yas
sudo install -m 0755 factory-bridge/ccw /usr/local/bin/ccw
sudo install -m 0755 factory-bridge/ccp /usr/local/bin/ccp
```

In a fresh cloud terminal, sign in to the new account:

```sh
yas auth login
```

Check the account state:

```sh
yas auth status
```

Start Claude from your project folder:

```sh
yas
```

The new profile starts without a login or copied account settings.
It still reads the instructions and settings in your project.
Complete the sign-in step yourself. Keep tokens and passwords out of tickets and reports.

Existing Claude sessions keep their current mode. When its work is safe to stop, exit Claude.
Then run the same launcher with `--continue` from the same project folder.
The existing `ccp` shell alias already selects bypass mode and can stay in place.
If an older shell has different launcher definitions, use a fresh terminal.

The launchers use `--dangerously-skip-permissions` as documented in
[Claude Code permission modes](https://code.claude.com/docs/en/permission-modes).

## Check the launcher without an account

```sh
node --test factory-bridge/test/yas.test.mjs
```

The test uses a fake Claude command and temporary profile folders. It does not use a real account.
