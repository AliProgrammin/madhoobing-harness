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
