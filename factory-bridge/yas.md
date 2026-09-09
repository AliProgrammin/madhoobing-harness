# The yas Claude profile

`yas` starts Claude with its own account profile at `~/.claude-yas`.
The launcher sets private directory permissions and removes inherited account token overrides.
It keeps the current project folder and passes each argument to Claude.
The existing `ccp` and `ccw` launchers keep their accounts and settings.

## Install on the cloud runner

Run this command from the repository folder:

```sh
sudo install -m 0755 factory-bridge/yas /usr/local/bin/yas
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

## Check the launcher without an account

```sh
node --test factory-bridge/test/yas.test.mjs
```

The test uses a fake Claude command and temporary profile folders. It does not use a real account.
