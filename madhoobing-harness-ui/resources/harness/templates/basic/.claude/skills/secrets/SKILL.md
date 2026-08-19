---
name: secrets
description: Use a credential without ever reading it, by running the command through Automic Vault's injection. Use when a task needs an API key, token, or password, when a command fails on authentication, or when you find a plaintext secret in the project.
menu: using a credential through Automic Vault without ever reading it
order: 11
optional: true
harness: true
keywords: av inject, av bless, av save, vault, automic
---

<!-- agreement
## Secrets
Never read, print, copy, or ask for a credential. Run the command that needs it through
`av inject +NAME -- <command>` so the value reaches the process and not you. See the `secrets` skill.
-->

# Secrets

You can **use** a secret without **seeing** one. Those are different operations, and only the first
is ever needed to get work done.

[Automic Vault](https://github.com/automic-vault/automic-vault) keeps credentials in the macOS
keychain behind approval gates, and injects them into a subprocess you launch. The value passes to
the process; it never passes through you, your context, or the transcript.

That matters beyond tidiness: a secret you never read cannot be leaked by you, logged by you, or
extracted from you by anything that reaches your context.

## The one thing to remember

```
av inject +TOKEN_NAME -- <the command that needs it>
```

The command runs with the secret in its environment. You see the command's output, not the secret.

## 1. Check the vault is there

```
av doctor claude
```

Not installed:

```
brew install --cask automic-vault/isotopes/automic-vault && open /Applications/Automic\ Vault.app
```

Installing is the user's call, not yours. Say it is needed and let them run it.

**Done when:** you know whether `av` is available.

## 2. Use the secret

```
av inject +GITHUB_TOKEN -- gh pr create --fill
av inject +DATABASE_URL -- npm run migrate
av inject +STRIPE_KEY +WEBHOOK_SECRET -- npm test
```

Several secrets go in one command. The subprocess gets them all; you get none.

Approval gates may prompt the user. Denied while the screen is asleep is normal, not a bug: ask them
to approve and run it again.

**Done when:** the command ran with the credential it needed.

## 3. When a secret does not exist yet

```
av save TOKEN_NAME
```

The user pastes the value into the vault prompt. Never ask them to paste a secret into the chat, and
never write one into a file for them.

**Done when:** the name exists in the vault and `av inject` works with it.

## 4. When you find a plaintext secret in the project

Committed keys, a `.env` that is tracked, a token hardcoded in a config file. Treat this as work,
not an aside:

```
av scan
av harden gh
./factory ticket new "Move the Stripe key out of config.ts into the vault" --type chore
```

Say what you found, where, and that it may need rotating if it reached a remote. Do not paste the
value into your report.

**Done when:** the exposure is a ticket, and the user knows whether rotation is needed.

## Never

- Read a secret to check it, print it, or echo it, including "just to confirm the format".
- Copy one into a file, a test fixture, a commit, a log line, or a message to the user.
- Ask the user to paste one into the conversation.
- Work around a denied approval. A denial is an answer: ask, do not route around it.

If a task seems to need the literal value, it almost certainly needs the command run with it
instead. Say what you are stuck on rather than reaching for the plaintext.
