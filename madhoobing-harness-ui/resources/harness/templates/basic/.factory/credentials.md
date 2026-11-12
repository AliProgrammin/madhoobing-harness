# Credentials

Yours, and never committed. This file is gitignored, and the pre-commit hook in `.githooks/`
refuses a commit that stages it. An agent writes a secret you pasted here only when you tell it
to. It also writes the test accounts that it creates for an app this project built. It reads a
value only to use it, and never prints one. The app shows this file beside the "Try it yourself"
notes in `memory.md`, so a test login is one click away.

Write whatever helps. One line each, label first:

- Staging admin: someone@example.com / hunter2
- Seeded user: demo@example.com / demo1234

Keep it to test logins - throwaway values for this project. Anything that would really hurt
to lose belongs in a proper secret store, not in a file.
