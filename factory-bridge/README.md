# factory-bridge

A small service on the runner machine. It carries Orbit tickets in and harness answers out.

- A new Orbit issue is typed as a prompt into the project's tmux session.
- Every line the harness writes to `.factory/state/outbox.jsonl` becomes a comment on the right
  Orbit issue.
- A reply on a waiting issue is typed back into the session.

Plain Node 22, ESM, no dependencies. Files:

| File | What it is |
| --- | --- |
| `bridge.mjs` | The daemon. One poll cycle per project, every `pollSeconds`. |
| `orbit.mjs` | The Orbit client: `POST {orbitUrl}/api/v1/actions/<name>` with a Bearer token. |
| `session.mjs` | tmux: type a line, read the pane. |
| `outbox.mjs` | Tail the outbox from a byte offset, and the dedupe key. |
| `config.example.json` | Copy to `~/.factory-bridge/config.json`. |
| `factory-bridge.service` | A systemd unit for user `ubuntu`. |
| `test/` | `node --test 'factory-bridge/test/*.test.mjs'` (also part of `npm test`) with a fake Orbit and a fake tmux. No network. |

## Install on the machine

```sh
mkdir -p ~/.factory-bridge
cp factory-bridge/config.example.json ~/.factory-bridge/config.json   # then edit it
printf 'ORBIT_TOKEN=orbit_pat_...\n' > ~/.factory-bridge/env
chmod 600 ~/.factory-bridge/env
sudo cp factory-bridge/factory-bridge.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now factory-bridge
journalctl -u factory-bridge -f
```

The unit expects the folder at `/home/ubuntu/factory-bridge` and node at `/usr/bin/node`. Change
the paths in the unit when the machine differs.

A hand check before enabling the unit:

```sh
ORBIT_TOKEN=orbit_pat_... node factory-bridge/bridge.mjs --once --config ~/.factory-bridge/config.json
```

`--once` runs one poll cycle, prints its events, and exits 0.

## Config

```json
{
  "orbitUrl": "https://orbit.example.com",
  "orbitTokenEnv": "ORBIT_TOKEN",
  "pollSeconds": 60,
  "inbox": "AIPICK",
  "codebases": [
    { "name": "todo", "describe": "The plain todo list app.", "session": "todo", "checkout": "/home/ubuntu/projects/factory-todo", "repo": "git@github.com-todo:AliProgrammin/factory-todo.git" }
  ]
}
```

- `inbox` is the one Orbit project the bridge reads. A ticket in any other project is never
  picked up. The person decides what the factory gets by filing it there.
- `codebases[]`: one entry per codebase the factory can build. `name` is what a person writes
  in "route to <name>". `describe` is one line the router reads to pick a codebase. `session` is
  the tmux session name, `checkout` the harness project on disk (it has `./factory` and
  `.factory/`), `repo` the remote the session pushes to. With one codebase every ticket goes
  there.
- `orbitTokenEnv` names the environment variable that holds the token. The token is never read
  from the file.
- Optional: `adminLabel` (default `factory-admin`), `tmux` (the binary, default `tmux`) and
  `stateFile` (default `~/.factory-bridge/state.json`).

The token's Orbit user is the bridge's identity. Its comments carry that user's name, and a
comment by any other name counts as an answer. Give the bridge its own user; ours is Factory.

## Adding a codebase

One command on the runner, one paste into GitHub.

```sh
factory-codebase add <name> <repo-url> "<one line that says what the code is>"
```

The name is what people will write in "route to <name>", so keep it short: `orbit`, `todo`.
The line in quotes is what the router reads when it decides where a ticket belongs, so say
what the code is and name the repository. Orbit's is "Orbit, the Jira-like ticket and wiki
system used by the team: Next.js app, Prisma and Postgres ... Repository orbit."

The script makes a deploy key for that codebase alone (`~/.ssh/factory-<name>`) and prints
the public key with the paste instruction: GitHub, the repository's settings, deploy keys,
title `factory-runner`, write access ticked. It waits for Enter. Then, in order: the clone
lands in `/home/ubuntu/projects/<name>`; the harness goes in, in cloud mode, with every harness
file listed in `.git/info/exclude` so the project's own history never sees a board; the tmux
session `<name>` starts with a `shell` window beside it; the Harness app gets a tab called
"<name> session"; the entry goes into `~/.factory-bridge/config.json`; the bridge restarts.
The last lines are the summary, and they end with "file a ticket in AIPICK".

Run it twice and the second run says "exists" at every step and touches nothing. Run it before
the key is on GitHub and it stops at the clone with "The key is not on GitHub yet"; add the
key and run the same command again. `--no-wait` skips the Enter, for a scripted run.

It does not set up what the code itself needs: a database, an `.env`, `npm ci`. Orbit needed
Postgres in Docker and an `.env` with generated secrets before `npm run ci` was green
(ticket F029 has the recipe). Do that in the `shell` window before you file the first ticket.

`factory-codebase remove <name>` closes the tab, stops the session, takes the entry out of the
config and restarts the bridge. The clone and the key stay on disk, and it tells you where.

The source is `factory-bridge/factory-codebase` in this repository; the copy that runs is
`/usr/local/bin/factory-codebase` on the runner. The proof run is
`.factory/artifacts/F030-recipe-proof.txt`.

## The flow for a person

You file a ticket in the AIPICK project in Orbit. Nowhere else: that project is the factory's
only inbox. Write it the way you would for a colleague who has never seen the code: what you
want, why, and how you will know it is done. A screenshot helps. A one-line title with nothing
under it gets you a question back.

Within a minute the ticket has a comment, "Routed to orbit: ..." with the reason, and the label
`codebase:orbit`. When the bridge cannot tell where the work belongs, the comment is "Which
codebase is this for? Reply with one of: todo, orbit" and the label is `waiting-on-requester`.
Reply with the name and it starts.

You can overrule the routing at any time, before or after work started: comment "route to todo".
The first session stops, the second gets the brief, and the ticket says "Re-routed to todo by
<you>".

While it works, questions come back as comments. "Question for the requester: ..." with the
label `waiting-on-requester` is for you; answer in a comment and the label comes off. "Question
for the admin (...)" with `waiting-on-admin` is about access, credentials or environments and
goes to whoever runs the runner. Progress comments arrive as the work moves.

When the work is done and its checks are green, the ticket moves to In Review with a comment,
"In review. Evidence:", that lists the evidence files and names the pushed branch. Read the
evidence, open the branch on GitHub, try it. Comments on the ticket reach the session, so a
change request is one more comment.

Done is a comment, "Done: 3 evidence files, 2 harness tickets." The factory never merges and
never deploys to production. You merge the branch on GitHub yourself, when you are satisfied.

## What one poll cycle does

Once for the inbox, then for each codebase, in this order:

1. **Pick up.** `issue.list` on the inbox with `updatedSince` (the newest `updatedAt` seen so
   far). Every issue the bridge has not seen, unless it is done, in review, or carries the admin
   label, is routed: the bridge reads `issue.get` for the description and asks the router which
   codebase it belongs to. The router is `claude -p` on the runner's own login, given the title,
   the description and each codebase's `describe` line, answering with one JSON object
   (`codebase`, `confidence`, `reason`). With one codebase there is no call.
   - **Confident** (a known name at confidence 0.7 or more): the bridge types one line into that
     codebase's session - the key, the title, the description, and the instruction to grill it,
     write harness tickets with the Orbit key in each title, work on a branch, push it at
     in-review, and build to done - then comments "Routed to <name>: <reason>. Picked up by the
     factory runner on <host>, session <name>.", labels the issue `codebase:<name>`, and stores
     the mapping. Newlines in the description become spaces, because a newline would submit the
     prompt early.
   - **Unsure** (null, an unknown name, low confidence, no JSON, a failed or slow call): the
     bridge comments "Which codebase is this for? Reply with one of: <names>. <reason>", labels
     the issue `waiting-on-requester`, and waits. The first comment by a person that names a
     codebase starts it there, with "Routed to <name> by <person>". A comment that names none
     gets the list again.
   Mind the first poll: it picks up every open issue in the inbox.
2. **Tail the outbox.** `<checkout>/.factory/state/outbox.jsonl` from the stored offset. The
   Orbit issue for a line is the mapped key named in the harness ticket's title
   (`<checkout>/.factory/tickets/*/<id>-*.md`), or the checkout's only open mapped issue.

   | Outbox line | Orbit |
   | --- | --- |
   | `question` to the requester | Comment "Question for the requester: ..." and label `waiting-on-requester`. |
   | `question` to the admin | Comment "Question for the admin (<key>): ..." and label `waiting-on-admin`, plus the same comment in the admin inbox. |
   | `report` | Comment "Progress: <asked>" with the bullets. |
   | `status` to `in-review` | Comment "In review. Evidence:" with the ticket's `## Evidence` lines, and `issue.update` to the project's review status. |
   | `status` to `done` | Comment "Done: <n> evidence files, <k> harness tickets." |
   | `refused` | Comment in the admin inbox. |

   A line is delivered once: the dedupe key is `(kind, ticket, text)` and survives a restart.
3. **Read comments.** For every open inbox ticket, `issue.comments` after the stored cursor,
   and every comment by anyone but the bridge's own user is read once:
   - "route to <name>" moves the ticket to that codebase, at any time. The old session is told
     to stop, cancel its harness tickets for that key, and take the next ticket. The new session
     gets the brief. The ticket gets "Re-routed to <name> by <person>" and the `codebase:` label
     changes. An unknown name gets the list of codebases.
   - On a ticket the router could not place, the first comment that names a codebase starts it
     there.
   - On a ticket that waits on a question, the comment is typed as "Answer from the requester on
     <key>: <text>. Continue: ./factory next." and the waiting label comes off.
4. **Keep going.** When `./factory next --peek --json` in the checkout says `implement` and the
   pane's last non-empty line looks like a prompt (ends with `>`, `❯` or `$`), the bridge types
   "./factory next - take it." - at most once in ten minutes per session.
5. **Silence.** A session with an open mapped issue and no outbox line for ten minutes gets one
   admin comment with the pane's last 20 lines. The next outbox line arms it again.

The admin inbox is every open issue in the project with the admin label. When there is none, the
bridge creates one issue titled "Factory admin inbox" with that label, once, and comments there.
An admin answers a `waiting-on-admin` question on the ticket itself, not in the inbox.

## What Orbit does not have yet

Orbit's statuses are the fixed five: `BACKLOG TODO IN_PROGRESS IN_REVIEW DONE`. The two waiting
states do not exist, so the bridge marks waiting with the labels above. Orbit's `labels` replaces
the whole array, so the bridge reads the issue before every label change. Comments carry
`authorName` only, so the bridge tells its own comments apart by name, from `app.whoami`.

There is no upload action, so evidence goes into the in-review comment as the ticket's `## Evidence`
lines, not as attachments. The bridge does not know the session's cost, duration or model: the
harness does not write them to the outbox, so the done comment carries the evidence and ticket
counts only.

## State and logs

`~/.factory-bridge/state.json` holds the bridge's own user, the seen issues with their session,
checkout, comments cursor and waiting state, the outbox offset and timers per checkout, the
`updatedSince` mark and the admin inbox per project, and the last 5000 dedupe keys. Delete it to
start over; the dedupe keys go with it, so already-delivered lines go out again.

Every event is one JSON line on stdout: `pickup`, `delivered`, `duplicate`, `unmapped`, `answer`,
`nudge`, `silence`, `inbox-created`, `truncated`, `error`, `fatal`. A failing step is logged and
the cycle goes on with the next step and the next project.

## The runner in your browser

The EC2 runner shows its sessions through ttyd on its own localhost. Run `./factory-bridge/runner-terminal.sh`
after `aws login`. It forwards the port over SSM and opens `http://localhost:7682`. Sign in to Claude
Code inside that terminal with `/login`. Switch between project sessions with the tmux keys.

## The Harness app on the runner

The runner serves the Harness app itself at `https://d2s1isbdxjbrjf.cloudfront.net` (service
`harness-ui`, port 8080 open to CloudFront alone). Projects are the folders in
`/home/ubuntu/projects`. The first visit asks for the setup token, which sits in
`~/.harness-ui/setup-token` on the runner; read it in the runner terminal. Each project's
terminal is a herdr session on the runner (`herdr-session@<project>.service`); the todo project's
session has a tab that attaches the bridge's tmux session `todo`.
