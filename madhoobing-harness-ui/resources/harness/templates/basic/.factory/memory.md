# Product Decisions

Durable choices only: things that stay true after the task that produced them is finished.
One line each, dated, with the reason.

Write a decision here the moment the user makes one ("remove X", "we don't need Y", "keep Z"),
without waiting to be asked. Read this file before merging anything.

- YYYY-MM-DD: <decision> - <why>

Not for: ticket status, progress summaries, debug logs, or temporary notes. Those live in
`tickets/`.

# Try it yourself

What a person needs to open this project and use it: where it runs, what to sign in as, what
data is already seeded. Write a line the moment you learn one, so the next person does not
have to ask you.

- <label>: <url, account, or note>

Names and urls only. A password goes in `credentials.md` beside this file, which is
gitignored and yours, or into Automic Vault with `av save NAME`:

- Staging login: someone@example.com / see credentials.md
