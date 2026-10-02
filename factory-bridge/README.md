# factory-bridge

A small service on the runner machine. It carries Orbit tickets in and harness answers out.

This service is optional. Direct work through the browser-hosted Harness does not need it.
Interactive projects use `mode: local`, including on the runner. The unattended Orbit factory
uses `mode: cloud` in a separate checkout, with its own board and agent session. Do not register
an interactive checkout or session with the bridge.

- A new Orbit issue is typed as a prompt into the project's tmux session.
- Every line the harness writes to `.factory/state/outbox.jsonl` becomes a comment on the right
  Orbit issue.
- A reply on a waiting issue is typed back into the session.

Node 22 and ESM. Browser evidence uploads use Playwright; the basic bridge needs no packages. Files:

| File | What it is |
| --- | --- |
| `bridge.mjs` | The daemon. One poll cycle per project, every `pollSeconds`. |
| `orbit.mjs` | The Orbit client: `POST {orbitUrl}/api/v1/actions/<name>` with a Bearer token. |
| `session.mjs` | tmux: type a line without control bytes, read the pane. |
| `outbox.mjs` | Tail the outbox from a byte offset, and the dedupe key. |
| `evidence.mjs` | Read selected evidence and persist upload receipts and retry state. |
| `evidence-browser.mjs` | Upload through Orbit's existing Attach file button. |
| `evidence-browser.sh` | Run the persistent browser and its private login desktop. |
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

The factory runner keeps no token on its disk. Its unit runs `/usr/local/bin/factory-bridge-run`,
which reads `ORBIT_URL` and `ORBIT_TOKEN` from the SSM parameter `/factory/orbit-env` at start and
holds them in that process alone. Prefer that on any machine with a secret store. The `env` file
above is for a machine without one.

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

## Adding an unattended codebase

This command sets up the unattended Orbit workflow. Use a separate name and checkout from any
interactive project for the same repository.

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
want, why, and how you will know it is done. A one-line title with nothing under it gets you a
question back.

Attach a screenshot, a design or a PDF and the agent reads it. The bridge downloads every
attached file into the checkout and names its path in the brief, so a picture is part of the
requirement and not just a link the agent cannot open. Attach a file later, with a reply, and it
reaches the session with your answer. See "Attached files" below for the limits.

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

Done is a comment, "Done: 3 evidence files, 2 harness tickets." The factory builds on a branch and
pushes that branch. It does not merge on its own, and it never deploys to production. You merge the
branch when you are satisfied - or you tell the session to merge it, and it can, because cloud mode
no longer refuses a push to main.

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
     prompt early. Before it types, the bridge downloads the issue's attachments into
     `<checkout>/.factory/inbox/<key>/` and names each path in the brief. See "Attached files".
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
   | `refused` | Comment in the admin inbox with the rule only. Any part of the command can hold a secret, so the command stays on the runner. |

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
   admin comment. The comment holds no pane text, because the pane can hold a secret. The next
   outbox line arms it again.

The admin inbox is every open issue in the project with the admin label. When there is none, the
bridge creates one issue titled "Factory admin inbox" with that label, once, and comments there.
An admin answers a `waiting-on-admin` question on the ticket itself, not in the inbox.

## Attached files

A person's file on the ticket becomes a file in the checkout, because a tmux session cannot open
an Orbit page.

On every pickup, re-route and answer, the bridge calls `attachment.list` for the issue. For each
file it has not yet put in that checkout, it calls `attachment.url` for a short-lived presigned
GET, downloads the bytes, and writes them to:

```
<checkout>/.factory/inbox/<ORBIT-KEY>/<filename>
```

The brief then names each path and its MIME type, and tells the agent to read every one before it
plans.

The rules:

- Only a file with status `READY` comes down. A file still uploading is skipped, and the next
  cycle takes it.
- A file already in that checkout is never downloaded twice. A re-route to another codebase does
  download it again, into the new checkout.
- The folder gets a `.gitignore` of `*`. A person's files never enter git.
- A filename is a person's text, so only its base name is used, with the separators stripped. Two
  files of the same name become `shot.png` and `shot-2.png`.
- The presigned url is a secret. It is used once and never logged, never saved to the state file,
  and never put in a comment.
- One file that fails to download does not stop the ticket. The bridge comments the filename and
  types the rest of the brief.
- A file over 25 MB is skipped and reported, and never downloaded. That is Orbit's own cap
  (`orbit/lib/attachments-core.ts`), and the bridge holds to it on both the declared size and the
  bytes it receives.
- Orbit's allowed types are png, jpeg, gif, webp, svg+xml, pdf, the office formats, zip, xml and
  drawio, plain text, csv, markdown and json. Video is not allowed.
- A download that never answers gives up after 60 seconds, so one slow file cannot hold the poll
  loop and stop every other ticket.
- A refused `attachment.list` does not stop the ticket. The bridge says so on the ticket and works
  from the text alone.

The token needs the `attachments:read` scope.

## What Orbit does not have yet

Orbit's statuses are the fixed five: `BACKLOG TODO IN_PROGRESS IN_REVIEW DONE`. The two waiting
states do not exist, so the bridge marks waiting with the labels above. Orbit's `labels` replaces
the whole array, so the bridge reads the issue before every label change. Comments carry
`authorName` only, so the bridge tells its own comments apart by name, from `app.whoami`.

The live API has no upload action. With browser evidence enabled, selected files upload through
the existing UI as native attachments. Without it, the review comment contains evidence paths.
The bridge does not know the session's cost, duration or model: the harness does not write them
to the outbox, so the done comment carries the evidence and ticket counts only.

## Native evidence attachments

The agent chooses evidence when it helps prove the result. It saves a file under the codebase's
`.factory/artifacts/`, then runs:

```sh
./factory ticket evidence F001 .factory/artifacts/F001-screen.png "The completed form"
```

The harness ticket title must contain its AIPick key. A review or done event queues its evidence.
The bridge reads the CLI's evidence records and uploads selected files. It also checks for new
or changed evidence on those queued tickets in later cycles. It does not scan and upload all old
files on installation. Images and media are optional; reports are useful evidence too.

Install the browser dependency with `npm ci --prefix factory-bridge`. On the runner install
Xvfb, x11vnc, noVNC, websockify, x11-utils, and Playwright Chromium. The supplied browser service
uses the existing runner and listens on loopback only. Its login desktop reaches the user through
the cloud Harness's authenticated preview, not a public VNC port.

Copy `evidence-browser.sh` to `/home/ubuntu/.factory-bridge/` and its service to
`/etc/systemd/system/`. On Ubuntu 24.04, run the script with `sudo` and `--allow-sandbox`
to install its scoped AppArmor profile. Then enable and start `factory-evidence-browser`.
Keep the Chromium sandbox enabled. Refresh each codebase's harness CLI when installing this
bridge version; its evidence parser now accepts spaces in filenames.

Add this field to the existing bridge config:

```json
"evidenceBrowser": {
  "endpoint": "http://127.0.0.1:9333",
  "email": "factory@orbit.app"
}
```

Open the cloud Harness Browser tab and enter:

```text
http://localhost:3113/vnc.html?autoconnect=true&resize=scale&path=preview/3113/websockify
```

Sign in as Factory inside that browser. Its private profile stays on the runner. The bridge
checks the signed-in email before each new upload. It never copies cookies or reads passwords.
An expired login produces a ticket comment and a retry; it does not stop other ticket progress.

Files are limited to 25 MB. Images, PDF, Markdown, text, CSV, JSON, and MP4/WebM have MIME mappings.
Orbit has the final say on accepted types. The inspected Orbit version rejects video, so a video
can produce a clear refusal rather than an attachment. This integration does not change Orbit.

The attachment filename includes the ticket id and a content hash. The bridge checks the existing
attachments before an upload and confirms READY afterward. A pending upload is reported rather
than duplicated. Fix or remove that pending attachment in Orbit before retrying. File changes
create a new attachment; earlier evidence is kept. Retry delays rise to ten minutes, and the same
error is reported once until it changes. A later attachment confirmation names the actual file.

Only selected files inside the artifact directory can upload. Path escapes, empty files,
unsupported extensions, and files above the size limit fail before upload. The agent must never
select secrets or unrelated data; the uploader does not classify the contents of reports.

Run unit and bridge checks with `npm test`. The additional real-browser fixture is
`node --test factory-bridge/test/browser-proof.mjs`; it needs Chromium installed or the
`EVIDENCE_TEST_CHROMIUM` executable path. A live Orbit image round trip still needs the Factory
browser login and is recorded separately from the fixture test.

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

The app serves project files from a second port, the content origin (8081 next to
`--port 8080`), and dev-server previews from a third, the preview origin (8082). Through
CloudFront each port needs its own public url, or project pages and the Browser tab do not load
on the runner. The runner needs these changes for it:

- a second CloudFront distribution with the same settings as the first, with origin port 8081;
- a third CloudFront distribution with the same settings, with origin port 8082;
- security group rules for tcp 8081 and tcp 8082 from the CloudFront origin-facing prefix list
  alone;
- `--content-origin https://<the second distribution>.cloudfront.net` and
  `--preview-origin https://<the third distribution>.cloudfront.net` on the `harness-ui.service`
  command line.

`harness-ui.service` carries `KillMode=process`. The app starts a herdr server for a project that
has no unit of its own, inside the service's cgroup, and systemd's default kill mode ends the whole
group on a restart - the agents with it. With `KillMode=process` a restart ends the node process
alone and every session keeps running. Set it on a new runner before the first restart.
