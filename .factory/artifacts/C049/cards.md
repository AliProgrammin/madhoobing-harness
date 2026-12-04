# The question cards after the new rules - 2026-12-04

Each open card of each project was written again with real choices and context. One line for each card: what was done, and the command that undoes it.

## Madhoobing-harness

All 6 cards were written again: the cloud runner set-up, the clean-up of old harness copies, the memory clean-up proposals, the red-team review run, the banner test (a hand test, not solved), and the Orbit branches. To see a card as it was: `git show 6791a69~1:.factory/tickets/<folder>/<file>`.

# Cards list A

Undo for all docker cards: `git -C /Users/alihussain/Documents/Projects/docker-manged-agent revert 4655afa4 0bea1951` (Q20 and Q21 live in the untracked state file: copy back /private/tmp/claude-501/-Users-alihussain-Documents-Projects-Madhoobing-harness/90321ef0-95dd-4b0d-a8c7-ed605a430e21/scratchpad/cards-A/dma-questions.before.json to .factory/state/questions.json).
Undo for all Agentic-lab board changes: `git -C /Users/alihussain/Documents/Projects/Agentic-lab revert 5b1cc35a4` (this also takes back today's 21 answers, which were in the same commit).

## docker-manged-agent (10 cards before, 9 after, 1 group)

- docker-manged-agent | read-only database user for apps on the shared Aurora | written again (yes-no, no mark) | git revert 0bea1951
- docker-manged-agent | agents run their own read-only SQL on real data | written again (yes-no, no mark) | git revert 0bea1951
- docker-manged-agent | deploy an app from before the 409 fix again (f072-todo is the only one left) | written again (3 options: deploy f072-todo, tests are enough, keep open) | git revert 0bea1951
- docker-manged-agent | organization rule blocks the delete of app alarms (61 alarms) | written again (3 options), grouped under blocker "AWS organization admin" | git revert 0bea1951
- docker-manged-agent | cost tag forge-project for run cost per project | written again (yes-no), grouped under blocker "AWS organization admin"; recommendation taken off after the user's no on the same request in Agentic-lab | git revert 4655afa4 0bea1951
- docker-manged-agent | SES sandbox exit request | old - closed: AWS shows production access GRANTED (case 179355646600682, aws sesv2 get-account 2026-12-04) | ./factory ticket wait F112 "<old text>" --needs no-undo --yes "..."
- docker-manged-agent | second GitHub account to check the editor refusal live | written again (3 options: new test account, a colleague helps, tests are enough) | git revert 0bea1951
- docker-manged-agent | change the model of one real agent to prove the admin change | written again (2 options: change csv-stats now, wait for a real change) | git revert 0bea1951
- docker-manged-agent | delete old Docker volumes on this Mac, list Downloads | written again (4 options); context updated in the state file (116 GB free now; the iGrafx trial volume was used today) | restore dma-questions.before.json
- docker-manged-agent | k3s datastore crash fix (etcd, bigger server, keep SQLite) | written again (3 options, mark on A as the asking agent had it) | restore dma-questions.before.json

## Agentic-lab (0 cards before, 14 after, 1 group; 3 tickets parked)

Security first:
- Agentic-lab | leaked iGrafx dev key that still works | opened again (yes-no, mark on yes), blocker "iGrafx admin" | ./factory ticket wait C123 --clear
- Agentic-lab | break-glass alarm reaches nobody (0 subscribers on both stages, checked today) | opened again (2 options: your work address, both your addresses; mark on the first) | ./factory ticket wait C107 --clear

Other "Take the default" cards opened again:
- Agentic-lab | old port 2375 rule on the pilot sandbox server | opened again (yes-no, mark on yes: rule unused, checked today) | ./factory ticket wait C093 --clear
- Agentic-lab | default rules of the 3 default security groups | opened again (yes-no, mark on yes: 0 interfaces, checked today) | ./factory ticket wait C092 --clear
- Agentic-lab | restore test of a pilot database backup | opened again (yes-no, no mark: spend) | ./factory ticket wait C095 --clear
- Agentic-lab | root MFA off, who holds root and the admin users | opened again (2 options), blocker "AWS organization admin" | ./factory ticket wait C098 --clear
- Agentic-lab | rotate the sign-in secret, owner of rotation | opened again (2 options), grouped under blocker "Secrets rotation owner" | ./factory ticket wait C099 --clear
- Agentic-lab | rotate the pilot secrets an old function held in plain text | opened again (2 options), grouped under blocker "Secrets rotation owner" | ./factory ticket wait C104 --clear
- Agentic-lab | lock image tags and scan new images | opened again (yes-no, no mark) | ./factory ticket wait C100 --clear
- Agentic-lab | read-only table owner check on pilot | opened again (yes-no, mark on yes) | ./factory ticket wait C103 --clear
- Agentic-lab | Beyon IT allows agenticlab.beyon-apps.com on the office filter | opened again (yes-no, mark on yes), blocker "Beyon IT" | ./factory ticket wait C120 --clear
- Agentic-lab | share link with a 6-digit code | hand test - not solved (no test mailbox on a work domain) | ./factory ticket wait F263 --clear
- Agentic-lab | join link with a new work address | hand test - not solved (same reason) | ./factory ticket wait F266 --clear
- Agentic-lab | link your 2 work addresses on pilot | hand test - not solved (pilot and your own mailbox) | ./factory ticket wait F267 --clear

Typed answers:
- Agentic-lab | Teams bot registration ("not yet") | parked: card written again, then a review file with "Not yet" applied through questions --apply | ./factory ticket unpark F141
- Agentic-lab | Entra test tenant ("not yet") | parked the same way | ./factory ticket unpark F153
- Agentic-lab | Anthropic key for the citation test ("no need for it now") | parked the same way | ./factory ticket unpark F126
- Agentic-lab | payer-account cost tags ("no") | other: not asked again; the only open line needs the tags, so the ticket has nothing else to do; left in blocked, not cancelled | -
- Agentic-lab | SharePoint site collection administrator ("nope") | other: not asked again; all 5 open lines need the assistant inside the SharePoint page, so nothing else can be done without that admin; left in in-progress, not cancelled | -
- Agentic-lab | Oracle Cloud tenancy ("remove this") | other: no ticket cancelled; parts to remove listed for the user; decision saved as D306 | ./factory memory retire D306 "<why>"
- Agentic-lab | Mohamed checks his one chat history ("done and old") | other: question closed, not asked again; ticket stays in review, 2 of 4 lines checked | -


# Cards list B

Undo for a project: `git revert --no-edit <commits>` in that project (board files only). Commits are local, not pushed.
- orlan-claude: 1145c1bc d02792d2
- atlas-platform: 8f0771b a2c7132
- agentic-infra: 8080a8d
- agentic-ctrl: 65e285c
- igrafx-trial: 67640fc

## orlan-claude (10 before, 10 after, 0 groups)
- orlan-claude | change the stored deck format and move all decks (B197) | written again, yes-no; default updated (compression is live) | git revert 1145c1bc d02792d2
- orlan-claude | paid Backblaze B2 bucket for live files (C018) | written again, yes-no, no recommendation (money) | git revert 1145c1bc d02792d2
- orlan-claude | accept dev work and deploy the Vivid Orlan, stop old instance (C019) | written again, yes-no, no recommendation (no undo) | git revert 1145c1bc d02792d2
- orlan-claude | PowerPoint folder access and Automation permission (C029) | written again, yes-no; hand test - not solved (needs macOS permissions); owner: user kept | git revert 1145c1bc d02792d2
- orlan-claude | plan the Claude and ChatGPT directory listings (F127) | written again, yes-no | git revert 1145c1bc d02792d2
- orlan-claude | accept the Microsoft Azure icon terms (F190) | written again, yes-no | git revert 1145c1bc d02792d2
- orlan-claude | side panel direction pick (F170, in progress, dead session) | written again, 4 options (3 directions and a mix), card only | git revert 1145c1bc d02792d2
- orlan-claude | publish CLI 0.15.0 to npm (B071) | written again, yes-no; context corrects the listener claim | git revert 1145c1bc d02792d2
- orlan-claude | remove the VPS CPU limit before the push of socket compression (B196) | old - left as it is. Proof: orlan.app /sync handshake answers "Sec-Websocket-Extensions: permessage-deflate" (checked 2026-12-04); commit 03f6718d is on origin/main with pass release receipts of 2026-11-12 and 2026-11-21 | -
- orlan-claude | Zernio payment method and Connect press (F150) | written again, yes-no, no recommendation (money) | git revert 1145c1bc d02792d2

## atlas-platform (11 before, 11 after, 1 group: Vivid with 5 cards)
- atlas-platform | production error service and alert person (C002) | written again, 3 options, recommend errors in the Atlas database | git revert 8f0771b a2c7132
- atlas-platform | terms of service text (C003) | grouped under blocker Vivid, yes-no | git revert 8f0771b a2c7132
- atlas-platform | privacy policy text (C004) | grouped under blocker Vivid, yes-no | git revert 8f0771b a2c7132
- atlas-platform | data deletion terms (C005) | grouped under blocker Vivid, yes-no | git revert 8f0771b a2c7132
- atlas-platform | messaging policy terms (C007) | grouped under blocker Vivid, yes-no | git revert 8f0771b a2c7132
- atlas-platform | message price table currency and owner (F018) | grouped under blocker Vivid, 3 options (USD, BHD, SAR) | git revert 8f0771b a2c7132
- atlas-platform | GitHub Actions billing (C012) | written again, yes-no, no recommendation (money) | git revert 8f0771b a2c7132
- atlas-platform | revoke the exposed Dokploy key (C013) | written again, yes-no | git revert 8f0771b a2c7132
- atlas-platform | Meta webhook secret owner (F016) | written again, 2 options, recommend each merchant's own app secret (matches D004) | git revert 8f0771b a2c7132
- atlas-platform | transactional mail provider (F019) | written again, 3 options (Resend, Amazon SES, Vivid SMTP), no recommendation (money) | git revert 8f0771b a2c7132
- atlas-platform | what an unverified merchant cannot do (F031) | written again, 3 options, recommend no send until verified | git revert 8f0771b a2c7132

## agentic-infra (6 before, 6 after, 1 group: Beyon IT with 4 cards)
- agentic-infra | scoped GitHub tokens and new zz-samples deploy key (C001) | written again, yes-no; context names the 2026-12-03 "keep for now" answer | git revert 8080a8d
- agentic-infra | Entra app registrations (F034) | grouped under blocker Beyon IT, yes-no | git revert 8080a8d
- agentic-infra | Beyon domain for app links (F035) | grouped under blocker Beyon IT, 3 options, recommend pilot.ai.beyon.com | git revert 8080a8d
- agentic-infra | CloudFront and AWS WAF (F036, held by a live session) | grouped under blocker Beyon IT, yes-no, card only | git revert 8080a8d
- agentic-infra | SIEM connection way and owner (F037, held by a live session) | grouped under blocker Beyon IT, 3 options, card only | git revert 8080a8d
- agentic-infra | build next: agents from a repository or a budget per person (Q12) | other: choices added (3 options); context and tried not changed, because the CLI keeps them for a repeated question | no git undo (state file is not tracked): ./factory ask "<same text>" with the old flags

## agentic-ctrl (1 before, 1 after, 0 groups)
- agentic-ctrl | CTRL web address and GitHub OAuth app (F007) | written again, 3 options (ctrl.beyon-apps.com, ctrl.pilot.ai.beyon.com, sslip.io), no recommendation | git revert 65e285c

## igrafx-trial (1 before, 1 after, 0 groups; one card cannot form a group)
- igrafx-trial | 7 groups of inputs from the client for the live tests (C011) | written again with a short question and a numbered list, blocker Batelco, yes-no; first wait time kept | git revert 67640fc
