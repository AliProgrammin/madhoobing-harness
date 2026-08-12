# Credentials

Yours, and never committed - this file is gitignored, and the agents working here are told
not to read it. The app shows it beside the "Try it yourself" notes in `memory.md`, so a test
login is one click away when you want to check something yourself.

Write whatever helps. One line each, label first:

- Staging admin: someone@example.com / hunter2
- Seeded user: demo@example.com / demo1234

For anything that would hurt to lose, use Automic Vault instead - `av save NAME` keeps the
value out of every file, and `av inject +NAME -- <command>` gets it to the process that needs
it without it passing through anyone.
