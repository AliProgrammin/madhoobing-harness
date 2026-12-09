---
id: F017
title: Orbit's ten remaining gaps, built by the factory itself
milestone: M4
blocked-by: [F016]
waiting-on:
owner: agent
waiting-since:
needs:
tried:
context:
yes:
asked-by:
options:
recommend:
parked-waiting-on: Do I put the 9 reviewed Orbit changes live, and switch its bridge to the instant signal? - default: the 9 changes stay in review
parked-tried: Each branch passed its review. The same deploy method (an ARM image built on this Mac) worked one time before.
parked-context: Orbit is the service that turns factory work items into builds. 9 changes passed review, each on its own branch, but none is live. The bridge checks for work once a minute, and the instant signal (a webhook) is ready.
parked-waiting-since: 2026-12-08T07:47:42.186Z
parked-needs: no-undo
parked-options: Deploy only - I merge and deploy the 9 changes, and the bridge keeps its 1-minute check | Both - I deploy the 9 changes, then switch the bridge to the webhook | Neither - the 9 branches stay in review
parked-asked-by: 77e2b5e0-ad42-4abb-9448-6cac6254cb72
parked-recommend: Deploy only - you get the 9 fixes now, and the bridge switch is a second risk that is easier to check alone
parked: 2026-12-09T08:12:34.790Z
parked-by: user
---

## Goal

The factory's first real work is its own front door: the ten Orbit gaps the research named are
filed as Orbit tickets in the Factory workspace and built by the machine.

## Done when

- [ ] Ten Orbit issues exist in the Factory workspace, one per gap: attachment upload with video
      and a larger cap, comment kind and answeredAt, the two waiting statuses with board columns,
      the admin inbox and notifyWorkspaceAdmins, agent identity on comments, a per-project token,
      add_labels, a notifications action, and the webhook.
- [ ] Each one is built by the bridge and the machine, ends in review with evidence attached,
      and the user promotes it.
- [ ] The bridge switches from polling to the webhook once that gap lands.

## Notes

The gaps with files and lines: `.factory/artifacts/research-orbit.md`, items 1, 4, 5, 6, 7, 8, 9,
11, 12, 13. This ticket is the first measurement of the factory: cycle time, questions asked,
cost per ticket, all from the audit lines the bridge posts.

## In flight, 2026-09-03 22:30

- ORBIT-1 filed in Orbit: attachment upload for an agent (gap 4). Picked up by the bridge on the
  Mac, built by an OpenCode session on a free model, branch `orbit-1-attachments`. Production
  is promoted by a human, so it ends in review.
- The remaining nine are filed one at a time after each lands, so one session works one gap.
- 2026-09-03 23:35: ORBIT-1 (attachment upload) and ORBIT-3 (single label add and remove) are
  built, verified by the orchestrator against every Orbit gate, pushed, and in review in Orbit.
  ORBIT-4 (question comments) is filed. Each ran on OpenCode with a free model, 25 and 30 minutes.
- 2026-09-03 23:55: ORBIT-4 (question comments) verified and in review: one clean commit,
  evidence named with the harness id. Three of ten gaps done. ORBIT-5 (waiting statuses) filed.
- 2026-09-04 00:25: ORBIT-5 (the two waiting statuses, with board columns) verified and in
  review. Four of ten gaps done. ORBIT-6 (admin notifications) filed.
- 2026-09-04 00:50: ORBIT-6 (admin notifications) verified and in review, built by a Claude Code
  session in eight minutes after the free model's quota ran out. Five of ten gaps done. ORBIT-7
  (the webhook) filed.
- 2026-09-04 01:10: ORBIT-7 (the webhook) verified and in review, 13 minutes on Claude Code. Six
  of ten gaps done. ORBIT-8 (a token scoped to one project) filed.
- 2026-09-04 01:40: ORBIT-8 (a token scoped to one project) verified and in review. Seven of ten
  gaps done. ORBIT-9 (notifications readable by an agent) filed.
- 2026-09-04 01:55: ORBIT-9 (notifications readable by an agent) verified and in review. Eight of
  ten gaps done. ORBIT-10 (the agent's name on its comments), the last, filed.
- 2026-09-04 02:20: ORBIT-10 (the agent's name on its comments) verified and in review. All ten
  gaps are built, verified against every Orbit gate, pushed, and in review in Orbit: ORBIT-1, 3,
  4, 5, 6, 7, 8, 9 and 10 (ORBIT-1 covered two gaps). What is left is the user's: promote them to
  production; the bridge switches to the webhook once ORBIT-7 is live.

## Commits

- 73483d6 board: F017 in progress, ORBIT-1 in flight
- 928d2e7 board: F017 progress, the night's report

## Checks

- 2026-09-03 green: nine Orbit branches, each run alone through typecheck, actions:check, unit and integration; all green; all pushed; all in review in Orbit

## Answers

- 2026-12-09 Do I put the 9 reviewed Orbit changes live, and switch its bridge to the instant signal? - Answer: Not yet
