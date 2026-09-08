# C016 cloud performance baseline

This read-only diagnosis ran on 2026-09-08, from 18:09 to 18:12 UTC.
Target: EC2 i-0818afbc262c8dc99, us-east-1, account 879381253378.
Public URL: https://d2s1isbdxjbrjf.cloudfront.net.
No cloud file, service, instance, login, or terminal state changed.
SSM ran diagnostic commands only. This report is the only local file change.
No credentials, tokens, process environments, browser profiles, or credential files were read.

## Findings

The main measured problem is CPU contention from an old Playwright browser job.
Network delay also affects remote interaction. Memory and storage capacity do not explain the delay.
No authenticated interaction or terminal echo timing was measured. The parent agent owns the current browser and login work.

| Measurement | Result |
| --- | --- |
| Instance | t3.xlarge, 4 vCPUs, 16 GiB, unlimited credits |
| CloudWatch CPU, prior 24 full hourly buckets | 82.35-84.63% average per bucket |
| Load average | 5.05 / 5.16 / 5.26 on 4 CPUs |
| CPU pressure | some avg10 35.98%, avg60 34.00%, avg300 33.73% |
| Live vmstat, five interval samples | 12-19% idle, 0% I/O wait, 1-9 runnable processes |
| Chrome PID 159260, five-second pidstat average | 213.6% CPU, about 446 MiB RSS |
| Chrome PID 159292, five-second pidstat average | 106.2% CPU, about 997 MiB RSS |
| Harness PID 694640, same interval | 1.4% CPU, about 94 MiB RSS |
| Available memory | 9,052 MiB of 15,783 MiB |
| Memory pressure | some and full avg10/60/300 all zero |
| Swap | None |
| Root volume | gp3, 100 GiB, 3,000 IOPS, 125 MiB/s |
| Filesystem | 20% space used, 5% inodes used |
| Disk interval sample | 0-8% utilization, peak 228 writes/s and 53.8 MiB/s |
| Disk write latency in active intervals | 1.00-4.85 ms |
| I/O pressure | some avg60 1.78%, full avg60 0.30% |

CPU percentages from pidstat use one core as 100%. The two Chrome processes consume about 3.2 of the four cores.
The interval samples support the lifetime CPU figures from ps. These are not just historical averages.
Disk writes occur in bursts, but the samples show no sustained disk saturation.

## Process ownership and service state

The busy processes started on September 5 at 12:41 UTC. Their age is about 77.5 hours.
They descend from Chrome PID 159240 and Node PID 159224. Node PID 159224 has parent PID 1.
Its working directory is /home/ubuntu/projects/madhoobdev.
Chrome uses the Playwright chromium_headless_shell-1243 executable.
Both busy processes belong to this user scope:

`/user.slice/user-1000.slice/user@1000.service/tmux-spawn-235a178a-6c83-4703-a2a3-4b37bec11f4e.scope`

They do not belong to factory-evidence-browser.service. Their start time predates the current C016 login work.
The process ancestry suggests a leftover automation job. Its purpose and owner remain unconfirmed.
Age alone does not prove that a job is safe to stop.

| Service | State | Main PID | Restarts | Active since UTC |
| --- | --- | --- | --- | --- |
| harness-ui | active/running | 694640 | 0 | September 7, 16:23:57 |
| factory-evidence-browser | active/running | 94825 | 9 | September 5, 05:49:31 |
| factory-bridge | active/running | 161658 | 0 | September 5, 12:47:49 |

herdr-server, herdr-session@factory-todo, factory-ttyd, and SSM were active/running.
`systemctl --failed` returned no failed units. The evidence-browser restart count is historical, not proof of a current restart loop.
The app listens on port 8080. The evidence browser listens on loopback port 9333.

## Request timing

All requests were unauthenticated GET /login calls with response bodies discarded. All returned HTTP 200.
Each sample used a new curl process, so public timings include connection setup.

| Route | Samples | Total time |
| --- | --- | --- |
| Runner to 127.0.0.1:8080 | 5 | 1.005-2.058 ms, median 1.417 ms |
| Runner to CloudFront | 3 | 68.7-98.8 ms, median 87.5 ms |
| This Mac to CloudFront | 5 | 520.8-1,190.2 ms, median 586.1 ms |

The first Mac request included 240 ms of DNS lookup. Later DNS lookups took 2.6-4.6 ms.
Mac TCP connection times were 128-183 ms. Later full requests took 521-643 ms.
This proves a material network component for this client path. It does not isolate CloudFront overhead from routing and TLS.
A persistent WebSocket does not pay a new TLS handshake per key. These HTTP totals are not terminal echo measurements.
An EC2 size change cannot remove the network round trip to us-east-1.

## Credits and cost

CloudWatch reports zero CPUCreditBalance throughout the window. CPUSurplusCreditBalance stays at 2,304 credits.
Full hourly CPUSurplusCreditsCharged values range from 101.83 to 107.10 credits, usually about 106.
Unlimited mode permits sustained CPU use after credits expire. Zero credits alone does not prove throttling.
The measured issue is contention plus extra charges.

The AWS Pricing API returned these Linux shared-tenancy On-Demand rates for us-east-1 on September 8.
Monthly estimates use 730 hours. They exclude storage, network, tax, and discounts.

| Option | Hourly compute cost | Monthly estimate | Tradeoff |
| --- | --- | --- | --- |
| Current t3.xlarge base | $0.1664 | $121.47 | Cheapest after removal of unnecessary CPU work |
| Current t3.xlarge at measured surplus | About $0.2547 | About $185.96 | About $64.48/month of surplus charges at this rate |
| m7i.xlarge | $0.2016 | $147.17 | 4 vCPUs and 16 GiB, sustained CPU without credit charges |
| m7i.2xlarge | $0.4032 | $294.34 | 8 vCPUs and 32 GiB, more room for concurrent builds and browsers |

The surplus estimate is 106 credits / 60 * $0.05 per vCPU-hour = $0.0883 per hour.
AWS documents that rate in its [On-Demand pricing](https://aws.amazon.com/ec2/pricing/on-demand/).
AWS explains unlimited operation in [the EC2 guide](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/burstable-performance-instances-unlimited-mode.html).
The m7i.xlarge saves about $39/month against the measured sustained load, but costs about $26/month more than the clean t3 base.
The m7i.2xlarge costs about $108/month more than the measured current compute cost.
No replacement instance benchmark ran. A same-core replacement does not guarantee relief from an active CPU-heavy job.

## Server and terminal paths

The source paths below are relative to madhoobing-harness-ui.
The local commit is 483a1ac9647f953253c7e6ee89bb6262ebcd6a86.
The cloud checkout commit is 5a3960c9042d7660d26378c0023c6cde894eca19.
SHA-256 matches for src/server/index.ts and src/renderer/src/web/bridge.ts prove those source files match.
src/core/terminal.ts differs. The cloud copy lacks the newer workspace-bind wait.
The cloud server bundle timestamp is September 7 at 16:23:57 UTC. Source checks do not prove bundle equivalence.

1. src/renderer/src/web/bridge.ts:18 opens one /ws connection. Line 62 sends each request with its ID.
2. src/server/index.ts:570 dispatches requests through the handler table. Async requests can overlap.
3. src/core/handlers.ts:170-181 routes terminal open, write, and resize calls to the PTY code.
4. src/core/terminal.ts spawns a herdr client. PTY output becomes terminal:data through the server broadcast at src/server/index.ts:51.
5. src/renderer/src/components/Dock.tsx:137 writes those events into xterm. Line 150 sends keyboard data immediately through terminal.write.

There is no 500 ms polling delay in the terminal data path. The 500 ms polling interval belongs to the board filesystem watcher.
The bridge sends keystrokes without awaiting the prior reply, so it does not serialize keys by round trip.
All sockets receive terminal output broadcasts. The renderer filters by project ID. Large output can increase shared socket traffic.

Code risks remain unmeasured:

- Both terminal versions schedule reloadSession 1,500 ms after open when scroll settings exist. It uses execFileSync with a 5,000 ms timeout.
- That synchronous call can block HTTP and every WebSocket handler on the Node event loop. Convert it to async if stalls remain near attach.
- The bridge has no request timeout or heartbeat. A half-open socket can leave requests pending until transport closure.
- Local src/core/herdr.ts:125 queries project sessions serially. Each call has a 5,000 ms timeout.
- Local src/renderer/src/App.tsx:70 starts polls every 2,500 ms without an in-flight guard. Slow session calls can overlap poll cycles.
- The local terminal workspace wait is absent from the cloud source. Do not attribute cloud delays to that new local wait.

These risks need targeted timing before they become confirmed causes. No server or terminal source changed during this diagnosis.

## Minimal repair recommendation

First, identify the owner of the September 5 madhoobdev Playwright job.
If the owner confirms that its work ended, close only that job and its browser tree through the parent agent.
Keep the evidence-browser service and the current login browser intact.
Then measure CPU, pressure, local HTTP, and authenticated terminal echo again under normal use.
Browser job cleanup needs a bounded lifetime and a finally-close path to prevent recurrence.

Keep the t3.xlarge if CPU contention clears after cleanup and normal use stays below its credit baseline.
Use m7i.xlarge if sustained necessary work keeps CPU use high and surplus charges recur.
Use m7i.2xlarge if necessary concurrent work still fills four CPUs. It doubles CPU and memory capacity at a higher cost.
An instance resize requires a planned stop/start and interruption of active work. This diagnosis did not resize the runner.

If delays remain, measure authenticated WebSocket round trips and key-to-echo timing from the parent browser.
Time reloadSession and pane polling before broader code changes. The login benchmark alone cannot prove those paths are fast.

## Evidence commands and limits

Successful read-only AWS calls: ec2 describe-instances, describe-instance-credit-specifications, describe-volumes, cloudwatch get-metric-data, and pricing get-products.
All five credit/CPU metric series returned StatusCode Complete.
SSM command IDs:

- 04dcb867-6fcd-46ba-9172-dcd80d2f5275: uptime, free, df, pressure, vmstat, ps, service list, ss, iostat.
- fe43ada2-da56-4e0a-ae6a-804b08efb074: process ancestry, cgroups, service properties, pidstat, local and public curl.
- b52e7dee-f09f-4c39-a8ab-6648f8c72f5a: process age, cwd, executable, failed units, source hashes, disk interval sample.
- cbe05aff-f536-402a-b731-0bc3cb18b3df: Git revision as ubuntu, terminal source, bundle metadata.

All SSM invocations returned Success. Individual command failures still matter:

- The initial root Git revision check failed: `fatal: detected dubious ownership in repository`.
- The retry as ubuntu succeeded. No Git configuration changed.
- The first price formatter failed: `Cannot index string with string "priceDimensions"`.
- The corrected jq formatter succeeded for all three prices.

No application checks ran because no application code changed. The declared root test command is npm test.
No login, browser content, terminal output, or credential state was inspected.
The short samples do not exclude brief future I/O stalls or client rendering delays.
