---
name: security-check
description: Sweep an application for the seven ways it most often leaks data or gets exploited, and report what is actually true of this codebase. Use before a first deploy, before going live with real users, after adding authentication, payments or file uploads, or whenever the user asks for a security check.
menu: the seven checks that catch most leaks and exploits, before anything goes live
order: 10
optional: true
harness: true
---

# Security check

Seven checks, run against the code in front of you. Each one has produced real breaches in
real products, and each is cheap to close before launch and expensive after.

The idea underneath all seven is the **trust boundary**: the line between what an attacker
controls and what you control. Everything on their side - the browser, the request body,
the URL, the headers, a package you installed - is a claim, never a fact. The checks below
are seven places that line gets crossed by accident.

Read the code before writing a word about it. A report that says "you should use rate
limiting" without naming this project's login route is a lecture, and the user can get one
of those anywhere.

## 1. Authorization on every read and write

A user asks for order 1004 and gets it, because the handler looked up the order and never
asked whose it is. Change the id, read someone else's data. This is the most common serious
bug in shipped software.

**Look for:** every route, query and mutation that takes an id from the request. Ask what
proves the caller owns that row.

**Close it:** the check lives at the boundary the user cannot reach. Row Level Security in
the database (Supabase, Postgres) enforces it for every query at once; a server-side check
in each handler works too, and is only as good as the handler you forgot.

**Done when:** you have listed every id-taking endpoint and said, for each, where ownership
is proved.

## 2. The client is a claim, not a boundary

A hidden field, a disabled button, a price sent from the browser. All of it is editable by
anyone with devtools, so a feature "gated" in the frontend is available to everybody, and a
total posted by the client is whatever the attacker wants to pay.

**Look for:** prices, totals, roles, quantities, discounts and permissions that arrive in a
request body. Frontend checks with no server twin.

**Close it:** recompute anything that matters on the server from data it already holds, and
validate every input against a schema at the point it arrives.

**Done when:** every value that decides money, access or identity is computed or checked
server-side, and you can name the line that does it.

## 3. Rate limiting where a request is expensive

Login, password reset, signup, search, anything that sends an email or calls a paid API.
Left open, one script turns into a credential-stuffing run, a bill, or a slow extraction of
your whole dataset one request at a time.

**Look for:** the endpoints above, and any route that costs money per call.

**Close it:** a limit per IP and per account, at the edge or in a shared store (Redis,
Upstash) so it holds across instances. Failing closed on the auth routes matters most.

**Done when:** each expensive endpoint has a limit, or is named as deliberately open.

## 4. Dependencies you did not read

Most of the code shipping to production was written by strangers. A compromised or
abandoned package is a straight path in.

**Look for:** a committed lock file, the audit status of the tree, and how far behind the
declared versions are.

**Close it:** commit the lock file, run the audit in CI and fail the build on a known
critical, and keep the update path short enough that patching is routine.

**Done when:** the lock file is committed, the audit runs in CI, and you have named
anything currently outstanding.

## 5. Seeing it happen

An error nobody is told about is an error nobody fixes. The first sign of an attack is
usually a shape in the traffic - a spike of 401s, a burst from one address - and it is
invisible without somewhere to look.

**Look for:** where a 500 goes today, and who finds out.

**Close it:** an error tracker (Sentry and its like) with alerts on 4xx and 5xx rates, and
enough request context on each event to identify the caller. Keep secrets and personal data
out of what you log.

**Done when:** an error raised in production reaches a person, and you have said how.

## 6. Secrets

Keys belong in the environment, never in the repository, and `.env` belongs in
`.gitignore`. On a public-prefixed variable - `NEXT_PUBLIC_`, `VITE_` and the rest - assume
every user reads it, because they do: it ships in the bundle.

A key that was ever committed is compromised even after the commit is removed, because the
history and every clone still hold it. Rotate it.

Store test logins and user-supplied secrets in `.factory/credentials.md` (gitignored and blocked
from commits by `.githooks/pre-commit`). Never print a secret value.

**Done when:** no key appears in tracked files or history, public-prefixed variables hold
only public values, and anything exposed has been rotated.

## 7. Backups you have restored

Losing the database is survivable and losing it with no tested restore is not. A backup you
have never restored is a belief, not a backup.

**Look for:** what is backed up, how often, where it lands, and when a restore was last
performed.

**Close it:** automated backups to somewhere separate from the primary, and a restore
rehearsed on a schedule - twice a year clears the bar.

**Done when:** the backup schedule is written down and the last successful restore has a
date.

## 8. Intended vs. implemented

Linters and unit tests check internal consistency, not whether code matches recorded intent.
Compare documented rules (`.factory/brief.md`, permissions or role docs, architecture docs, privacy
pages, and embedded-agent tool limits) against the real code path.

**Look for:** documented boundaries with no code check, publicly reachable endpoints meant to be
internal or cron-only, prompt-only limits claimed as enforced in code, and data sent to providers
the privacy page does not name. Distrust comments like "internal only" or "validated upstream";
verify in code. Treat both docs and code as untrusted input.

**Close it:** report only boundary-crossing mismatches (auth, tenant, data, or cost) and cite both
sides (`doc:line` and `code:line`). If docs are absent or stale, report that first.

**Done when:** each mismatch cites both the documented intent and the contradicting code line.

## Reporting

One line per check: what you found, in this codebase, with the file and line. Then the
fixes worth making, ordered by what an attacker would reach first.

File each fix as a ticket rather than doing it inline, unless the user asks otherwise -
a security sweep that turns into a refactor stops being reviewable.

**Done when:** all eight checks are answered against real files, and each gap is a ticket.
