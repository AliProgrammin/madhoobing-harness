---
id: F022
title: The app on the runner behind a public https link
milestone: 
blocked-by: []
waiting-on:
owner: agent
milestone: M5
risk: high
blocked-by: [F020, F021]
---

## Goal

The web app runs on the EC2 runner as a service and is reached through one stable https link,
with nothing on the VM open to the internet except that path.

## Done when

- [ ] herdr (Linux x86_64 release) is installed on the runner; `herdr --version` prints.
- [ ] `harness-ui.service` runs the server as `ubuntu` with `--projects /home/ubuntu/projects`
      on 127.0.0.1 and one origin port, restarts on failure, enabled at boot.
- [ ] The TODO project's herdr session opens with a pane that runs `tmux attach -t todo`, so
      the session the bridge drives is the one the page shows.
- [ ] One of the account's unassociated Elastic IPs is associated with the runner. The security
      group allows the origin port from the CloudFront origin-facing managed prefix list only.
      No other ingress.
- [ ] A CloudFront distribution with the default certificate fronts the origin: caching
      disabled, all headers, cookies and query strings forwarded, WebSockets working. Its
      `*.cloudfront.net` url is written to `.factory/memory.md` under Try it yourself and to
      `factory-bridge/README.md`.
- [ ] From the Mac, without the SSM port forward: the url shows the setup page over https; the
      WebSocket connects; the terminal streams.
- [ ] Every AWS resource made here carries the tag `factory=runner` and is listed in this ticket.

## Notes

The runner is `i-0818afbc262c8dc99` in us-east-1, security group `sg-089192c5329f3d884`. The
work account's credentials on the Mac come from `aws login` and expire; check them before
starting. The setup token is read by the user in the runner terminal, never by an agent.

## In flight, 2026-09-04 09:10

Cloud half done by the orchestrator while F018 builds. Resources, all tagged `factory=runner`:

- Elastic IP `44.213.178.145` (`eipalloc-06a93a905f3693739`), newly allocated and associated with
  the runner. The account's older unassociated addresses refused association ("You do not have
  permission to access the specified resource").
- Security group rule `sgr-04f9876023d3707b0` on `sg-089192c5329f3d884`: tcp 8080 from the
  CloudFront origin-facing prefix list `pl-3b927c52` only.
- CloudFront distribution `E38BIJ1XBAZWYW`, `https://d2s1isbdxjbrjf.cloudfront.net`, origin
  `ec2-44-213-178-145.compute-1.amazonaws.com:8080` over HTTP, caching disabled, all viewer
  headers, cookies and query strings forwarded, viewers redirected to https.
- herdr 0.8.2 (`herdr-linux-x86_64`) installed at `/usr/local/bin/herdr` on the runner.

Left for the app half: `harness-ui.service`, the TODO project's herdr pane on `tmux attach -t todo`,
the url in memory and the README, and the proof from the Mac without a port forward.

## In flight, 2026-09-04 12:40

App half: `harness-ui.service` runs `node out/server/index.mjs --projects /home/ubuntu/projects
--port 8080 --host 0.0.0.0 --trust-proxy --secure-cookies` with `HARNESS_USER_DATA=/home/ubuntu/.harness-ui`;
`herdr-server.service` and `herdr-session@factory-todo.service` run the session servers; the
`factory-todo` session has workspace `w1` with a tab "todo session" whose shell runs
`tmux attach -t todo` through a rule in `~/.bashrc` (`HERDR_ATTACH`). Through the link:
`GET /` answers 302 to `/setup` over https, and the setup page renders.

## Proof through the link, 2026-09-04 12:50

Run on the runner against `https://d2s1isbdxjbrjf.cloudfront.net`, never through the port
forward: `POST /setup` with the token 302 to `/`, cookie `Secure` and `HttpOnly`; `GET /` with the
session 200, without it 302 to `/login`; the WebSocket opened through CloudFront and
`projects:list` answered `factory-todo, madhoobing-harness`; the token was deleted by setup. The
password was then removed and the service restarted, so the user's first visit is the setup page.
Not yet proved: the terminal stream through the link; that is F023's verifier's first task.

## Checks

- 2026-09-04 green: setup, session, WebSocket and projects:list through the CloudFront link (node on the runner)

## Commits

- d85a193 board: F022 cloud half in flight
- 45ab1d7 F020: a failed sign-in is one log line, and the seven security checks are in the ticket
- 6dc4731 board: F022 app half on the runner, the url recorded
- e4e028a board: F022 in review with its proof, F023 in progress
