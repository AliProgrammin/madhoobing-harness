# Old questions through the gate (C048)

Date: 2026-12-04. Each old question had no reason. Each one went through the gate of the 7 reasons.

- card: the question stays open on the question page, with a reason. With no answer in 3 days, the CLI takes the default.
- closed - dead: the ticket or the question no longer applies, a later decision answers it, or another card asks the same.
- closed - the agent can decide: the question is an order, a priority, a reversible technical choice or a status note. The agent takes the default.

Total: 140 old questions. 64 cards, 58 closed - dead, 18 closed - the agent can decide.

## docker-manged-agent

42 old questions: 10 cards, 24 closed - dead, 8 closed - the agent can decide.

| Item | Question | Result | Reason | Default | Why it closed |
|---|---|---|---|---|---|
| F122 | Can read-only database users for apps go live on the shared production Aurora? | card | no-undo | I do not turn it on for shared data, and the ticket stays open | Not sure: The code was built on 2026-11-28 while the question still waited. I changed the question from 'build?' to 'go live?'. |
| F123 | Can a published agent run SQL that it writes, read-only, on real data? | card | no-undo | I do not turn it on for real data, and the ticket stays open | Not sure: The code was built on 2026-11-28 while the question still waited. I changed the question from 'build?' to 'go live?'. |
| B044 | Run a paid live session where QA must report an app that crashes at start? | closed - dead | - | no paid session until the user says yes; B107 part 2 goes first | D373 (2026-11-30): the user allows paid test sessions up to 50 USD in total with no new question. |
| B050 | Deploy one app that went live before the fix again, to prove the fix? | card | no-undo | I do not deploy a live app again until you name one, and the ticket stays open | - |
| B068 | Ask the org admin for an SCP exception so the gate role can delete forge-app alarms? | card | people | I do not delete the alarms. They stay, and previews make no new alarms | - |
| B123 | Raise the CI eval budget from 5 to 12 USD, or keep 5 USD? | closed - dead | - | keep 5 USD; CI evals stay red on budget | D373 (2026-11-30): the user allows spend up to 50 USD in total, the CI eval budget included. |
| B133 | Same second GitHub account as B136 | closed - dead | - | unit tests are the proof | Duplicate: the card on B136 asks for the same second account and names this ticket. |
| B136 | Add a second GitHub account to Beyon-TeamAI as an editor of team-hub? | card | access | The unit tests (TestSetupToken*, member role tests) are the proof for the editor case, and the live line stays open | - |
| F077 | Run one paid end-to-end session (about 3 USD) to check the session states? | closed - dead | - | no paid session until the user says yes | D373 (2026-11-30): the user approved the paid end-to-end test session and spend up to 50 USD. |
| F096 | Run one short test session (about 0.30 USD) to show Something else live? | closed - dead | - | no paid session; I check it in your next real session or the paid end-to-end run | D373 (2026-11-30): the user allows paid test sessions up to 50 USD in total with no new question. |
| F129 | Goes live with release C006 after the AWS sign-in | closed - the agent can decide | - | release with C006, then open a new project in a browser and in the terminal as the live proof | A status note, not a question. |
| F130 | Pick the next Team Hub try: a stronger builder model, a longer time cap, or stop | closed - dead | - | no new paid run; the climb stays open | D372 (2026-11-30): no stronger model, the climb works on the harness and skills, and the builder may get 300 minutes. |
| F156 | Only a real gateway outage shows the wait live | closed - the agent can decide | - | the unit tests (BackgroundTaskTest gateway tests) are the proof, and the next outage in a session log closes the line | A status note, not a question. |
| B052 | Run one paid end-to-end session (about 3 USD) to prove the live lines? | closed - dead | - | no paid session until the user says yes | D373 (2026-11-30): the user approved the paid end-to-end test session and spend up to 50 USD. |
| B060 | Run one paid end-to-end session (about 3 USD) to prove the live lines? | closed - dead | - | no paid session until the user says yes | D373 (2026-11-30): the user approved the paid end-to-end test session and spend up to 50 USD. |
| B067 | The preview sweep needs the gate image and the org rule; check on 2026-11-20 | closed - the agent can decide | - | check on 2026-11-20 | A status note, not a question. The org rule part is the card on B068. |
| B072 | Run one paid end-to-end session (about 3 USD) to prove the live lines? | closed - dead | - | no paid session until the user says yes | D373 (2026-11-30): the user approved the paid end-to-end test session and spend up to 50 USD. |
| B078 | Run one paid end-to-end session (about 3 USD) to prove the live lines? | closed - dead | - | no paid session until the user says yes | D373 (2026-11-30): the user approved the paid end-to-end test session and spend up to 50 USD. |
| B098 | Run one paid end-to-end session (about 3 USD) to prove the live lines? | closed - dead | - | no paid session until the user says yes | D373 (2026-11-30): the user approved the paid end-to-end test session and spend up to 50 USD. |
| B109 | Live proof needs one paid standalone agent session | closed - dead | - | I check it in your next real agent session, no test session | D373 (2026-11-30): the user allows paid test sessions up to 50 USD in total with no new question. |
| B110 | Live proof needs one real standalone agent session | closed - dead | - | I check it in your next real agent session | D373 (2026-11-30): the user allows paid test sessions up to 50 USD in total with no new question. |
| B113 | Prove the members-only chat at the next real connection approval? | closed - the agent can decide | - | prove it at your next real approval; tests cover it and the network lock is proven live | The agent can pick when to prove it. The question proposes no step that needs the user. |
| B117 | The new hand-over note shows live only after a session ends | closed - the agent can decide | - | check the next ended session | A status note, not a question. |
| B122 | The pinned mock question shows live only in a paid build session | closed - dead | - | check it in your next real session with a mock | D373 (2026-11-30): the user allows paid test sessions up to 50 USD in total with no new question. |
| F079 | Run one paid end-to-end session (about 3 USD) to prove the live lines? | closed - dead | - | no paid session until the user says yes | D373 (2026-11-30): the user approved the paid end-to-end test session and spend up to 50 USD. |
| F088 | Start a short jiralite session for its GitHub folder, or wait? | closed - dead | - | wait for the next real change of jiralite | D330 (2026-11-20): the user chose to destroy jiralite, so it gets no next deploy. |
| F101 | Run one paid build session for a connector written from API docs? | closed - dead | - | check it in your next real connector session | D373 (2026-11-30): the user allows paid test sessions up to 50 USD in total with no new question. |
| F102 | The setup chat with a file needs a paid session, and teach needs a CLI release | closed - dead | - | check in your next real setup chat; release the CLI with the next CLI release | D373 (2026-11-30) allows the paid test session. The CLI goes out with the next normal CLI release. |
| F107 | Raise your i-want-agent session budget by 1 USD to see the key card live? | closed - dead | - | no paid session from me in your project; the card stays deployed but not seen live | D373 (2026-11-30) allows paid test sessions. The agent can use its own test project, not yours. Not sure: The old question was about your own project. D373 covers the money, and the agent can make its own test project. |
| F110 | Can the org admin turn on the cost allocation tag forge-project? | card | people | Run cost shows the build cost only until then | - |
| F111 | The backup before a live deploy shows only at the next real live deploy | closed - the agent can decide | - | check at the next real deploy | A status note, not a question. |
| F112 | Send the AWS request to move the account out of the SES sandbox? | card | no-undo | I do not send the request, and codes reach only verified addresses | - |
| F115 | Change the model of one real agent now, or check at your first real change? | card | no-undo | I do not change a real agent, and I check it at your first real change | Not sure: The agent can take the default and wait. I kept it as a card because the other choice restarts a live agent. |
| F117 | The other previews reach 7 days without activity by 2026-11-27 | closed - the agent can decide | - | check the sweep log on 2026-11-21 and 2026-11-27 | A status note, not a question. |
| F118 | Live apps get the usage cap at their next deploy; jiralite with your yes on a restore | closed - dead | - | todolist and what get it at their next change; jiralite with your yes on a restore session | D330 (2026-11-20): the user chose to destroy jiralite and gatedemo. The other apps get the cap at their next change. |
| F121 | Two gateway copies: A, B (15 to 30 USD a month) or C; a backup model for single-model keys? | closed - the agent can decide | - | C, and no backup for single-model keys | A reversible technical choice. Option B costs money, and the default does not pick it. The ticket record already keeps no fallback for single-model keys. |
| Q2 | Run /login in this Claude Code session, then say continue | closed - dead | - | - | An old login problem of a session that ended on 2026-11-13. |
| Q8 (now Q20) | Delete unused named Docker volumes (data lost for good)? | card | no-undo | I do not remove any volume, and I do not list Downloads | - |
| Q13 | Give each app session 3.00 USD for one more review (9 USD), or stop the test? | closed - dead | - | stop: no more spend | D373 (2026-11-30): the user allows spend up to 50 USD in total with no new question. The test session ended. |
| Q16 | Approve the Team Hub target plan, and run aws login again | closed - dead | - | - | The Team Hub climb ran after it under D372 and D373 (2026-11-30), and the AWS login of that day is old. |
| Q18 | Ask the org admin for an SCP exception for the forge-app alarms? | closed - dead | - | - | Duplicate: the card on B068 asks the same and now holds the facts of this question. |
| Q19 (now Q21) | Which k3s datastore fix: (A) etcd, (B) a bigger node, or (C) keep SQLite? | card | no-undo | C: I keep SQLite and the watchdog as they are, and I do not change the datastore or the node | - |

## orlan-claude

39 old questions: 10 cards, 25 closed - dead, 4 closed - the agent can decide.

| Item | Question | Result | Reason | Default | Why it closed |
|---|---|---|---|---|---|
| C029 | Make ~/Documents/orlan-ppt, give PowerPoint access, and allow Harness to control PowerPoint? | card | access | I do not open the files in real PowerPoint. LibreOffice and the tests stay the proof, and the tickets stay open | - |
| B152 | Real PowerPoint access (the orlan-ppt folder or the Automation permission) | closed - dead | - | keep the entry in allow.json with LibreOffice as reference | Duplicate: the card on C029 asks for the same PowerPoint access and names this ticket. |
| B187 | Real PowerPoint access (the orlan-ppt folder or the Automation permission) | closed - dead | - | wait | Duplicate: the card on C029 asks for the same PowerPoint access and names this ticket. |
| B123 | Real PowerPoint access (the orlan-ppt folder or the Automation permission) | closed - dead | - | keep the entries under B123 | Duplicate: the card on C029 asks for the same PowerPoint access and names this ticket. |
| F201 | Real PowerPoint access (the orlan-ppt folder or the Automation permission) | closed - dead | - | wait; LibreOffice and the tests are green | Duplicate: the card on C029 asks for the same PowerPoint access and names this ticket. |
| F206 | Real PowerPoint access (the orlan-ppt folder or the Automation permission) | closed - dead | - | wait; LibreOffice and the tests are green | Duplicate: the card on C029 asks for the same PowerPoint access and names this ticket. |
| F207 | Real PowerPoint access (the orlan-ppt folder or the Automation permission) | closed - dead | - | wait; LibreOffice and the tests are green | Duplicate: the card on C029 asks for the same PowerPoint access and names this ticket. |
| F208 | Real PowerPoint access (the orlan-ppt folder or the Automation permission) | closed - dead | - | wait; LibreOffice and the tests are green | Duplicate: the card on C029 asks for the same PowerPoint access and names this ticket. |
| F209 | Real PowerPoint access (the orlan-ppt folder or the Automation permission) | closed - dead | - | wait; LibreOffice and the tests are green | Duplicate: the card on C029 asks for the same PowerPoint access and names this ticket. |
| F210 | Real PowerPoint access (the orlan-ppt folder or the Automation permission) | closed - dead | - | wait; LibreOffice and the tests are green | Duplicate: the card on C029 asks for the same PowerPoint access and names this ticket. |
| F213 | Real PowerPoint access (the orlan-ppt folder or the Automation permission) | closed - dead | - | wait; LibreOffice and the tests are green | Duplicate: the card on C029 asks for the same PowerPoint access and names this ticket. |
| F214 | Real PowerPoint access (the orlan-ppt folder or the Automation permission) | closed - dead | - | wait; LibreOffice and the tests are green | Duplicate: the card on C029 asks for the same PowerPoint access and names this ticket. |
| F239 | Real PowerPoint access (the orlan-ppt folder or the Automation permission) | closed - dead | - | wait | Duplicate: the card on C029 asks for the same PowerPoint access and names this ticket. |
| B197 | Approve a change of the stored deck format and a migration of all decks on dev and production? | card | no-undo | I do not start it, and compression (B196) goes first | - |
| C013 | Deferred by the user (D067): start M17 Finance only when the user asks | closed - dead | - | - | Not a question: D067 already records the user's decision. Do not start M17 until the user asks. |
| F069 | Deferred by the user (D067): start M17 Finance only when the user asks | closed - dead | - | - | Not a question: D067 already records the user's decision. Do not start M17 until the user asks. |
| F070 | Deferred by the user (D067): start M17 Finance only when the user asks | closed - dead | - | - | Not a question: D067 already records the user's decision. Do not start M17 until the user asks. |
| F071 | Deferred by the user (D067): start M17 Finance only when the user asks | closed - dead | - | - | Not a question: D067 already records the user's decision. Do not start M17 until the user asks. |
| F072 | Deferred by the user (D067): start M17 Finance only when the user asks | closed - dead | - | - | Not a question: D067 already records the user's decision. Do not start M17 until the user asks. |
| C018 | Make a private B2 bucket and key for live files (needs a payment card)? | card | money | Dev stays on disk, and I build and test the move script against a local S3 (MinIO) until the bucket exists | - |
| C019 | Accept milestones A to F on dev, then approve the Vivid deploy? | card | no-undo | I do not deploy to vivid.madhoob.dev, and I do not stop the old tenant | - |
| F127 | Plan the Claude and ChatGPT directory listings with you? | card | direction | I do not start them | - |
| F128 | Plan the directory listings with you | closed - dead | - | I do not start them | Duplicate: the card on F127 asks the same and names this ticket. |
| F129 | Plan the directory listings with you | closed - dead | - | I do not start them | Duplicate: the card on F127 asks the same and names this ticket. |
| F130 | Plan the directory listings with you | closed - dead | - | I do not start them | Duplicate: the card on F127 asks the same and names this ticket. |
| F174 | Waits on the F170 side panel pick | closed - dead | - | not built until F170 is picked | Duplicate: the card on F170 asks for the side panel pick, and the agent panel goes inside it. |
| F190 | Accept the Microsoft icon terms for Azure icons? | card | access | I ship the diagrams without Azure icons | Not sure: No reason fits well. Only the user can accept terms, so I used access. |
| F170 | Pick a side panel direction in the mock | card | look | I build nothing until you pick | - |
| B069 | Open a PPTX in the editor in your Team organisation and close it with no edit? | closed - the agent can decide | - | B069 stays in review on the local editor tests and the blind check | The agent can make its own Team test account on dev and do the check. |
| B071 | Publish CLI 0.15.0 to npm? | card | no-undo | I do not publish it, and npm keeps 0.14.0 | - |
| B199 | Publish the CLI (0.15.0) to npm? | closed - dead | - | it stays unpublished; the server refuses copies already, the agents only lack the --new way out | Duplicate: the card on B071 asks for the same CLI publish and names this ticket. |
| F164 | Publish the CLI (0.15.0) to npm? | closed - dead | - | no publish; after you say go, I publish and run Codex with only Node and the orlan CLI to make a 30 s reel on dev | Duplicate: the card on B071 asks for the same CLI publish and names this ticket. |
| F173 | Publish the CLI (0.15.0) to npm? | closed - dead | - | no publish; the listener is not on dev until you say go | Duplicate: the card on B071 asks for the same CLI publish and names this ticket. |
| B196 | Remove the 20% CPU limit of the VPS in hPanel? | card | access | I do not push to orlan.app, and a deploy builds on the throttled server | - |
| C020 | Sign in on orlan.app (production runs 97d65f7) and do the launch check | closed - dead | - | production stays on 97d65f7, rollback d26506b | Old version: production moved from 97d65f7 to bf6eed4 on 2026-10-26. The agent can do the launch check with its own test account. |
| F150 | Add a payment method at Zernio, then press Connect LinkedIn on dev? | card | money | I add no payment method. Connect shows the message for a plan that is not free, and nothing uses the Default profile | - |
| F166 | Ask an agent to explain a CDN on orlan.app and say if the board is clear | closed - the agent can decide | - | F166 stays in review on the dev check with an agent token | The agent can do this check itself with an agent token after the production push. |
| F167 | Ask an agent for a flowchart on orlan.app and say if it fixes the warnings | closed - the agent can decide | - | F167 stays in review on the dev warnings check | The agent can do this check itself with an agent token after the production push. |
| Q1 | Continue with C040 and C037 after the v3/v4 fix? | closed - the agent can decide | - | C040 and C037 stay on the board as normal open tickets | Order and priority. The session that asked ended on 2026-11-21. |

## Agentic-lab

31 old questions: 21 cards, 7 closed - dead, 3 closed - the agent can decide.

| Item | Question | Result | Reason | Default | Why it closed |
|---|---|---|---|---|---|
| C058 | Ask the payer admin to turn on the cost tag, or accept the measured task-hour figure? | closed - the agent can decide | - | accept the task-hour figure and close the ticket | The measured task-hour figure is enough proof. The agent can accept it. |
| C093 | Remove the hand-made port 2375 rule on the pilot sandbox host group? | card | no-undo | I do not remove the rule, and the ticket stays open | - |
| C095 | Restore a pilot database snapshot to a scratch cluster to time it? | card | no-undo | I do not run a restore test, and the ticket stays open | - |
| C098 | Who holds the AWS root login, and who owns the 10 admin users and their keys? | card | people | I do not change an IAM user, a key or the root login, and the ticket stays open | - |
| C099 | Rotate AUTH_SECRET on both stages (everyone signs in again), and who owns rotation? | card | no-undo | I do not rotate it, and the ticket stays open | - |
| C100 | Make the shared image repositories immutable and turn on scan-on-push? | card | no-undo | I pin images by digest in code only, and I do not change the repositories | - |
| C103 | Run one read-only task on pilot that lists table owners? | card | limit | I do not run a task on pilot, and the proof stays on the test stage only | - |
| C104 | Rotate on pilot the secrets that the old function held in plain text, and who owns them? | card | no-undo | I do not rotate them, and the ticket stays open | - |
| C107 | Which email addresses receive the break-glass alarm? | card | people | All other work goes on, and the alarm reaches nobody until you name them | - |
| C120 | Ask Beyon IT to allow *.beyon-apps.com on the office web filter? | card | people | Pilot stays on its CloudFront address d316p3mb2m1muf.cloudfront.net | - |
| C123 | Revoke the iGrafx dev API key and make a new one? | card | access | I change nothing until you answer | - |
| C091 | The production part of the HTTPS-only load balancer waits for the production window | closed - the agent can decide | - | CloudFront-only access with the secret header stays in place on pilot | A status note, not a question. The production window has its own card (C092). |
| C092 | Remove the default rules of the default security groups of 3 VPCs? | card | no-undo | I leave the rules, and the ticket stays open on that one line | - |
| F288 | Get a KnowAi site admin to allow the assistant domains, or give App Catalog access? | card | people | I keep the draft unpublished and leave pilot unchanged | - |
| B389 | Mohamed signs in on pilot: does he see one chat history? | card | people | B389 stays in review | Not sure: The test stage already proves it. The agent can maybe accept that proof, but the pilot check needs a real person. |
| F263 | Open a share link with the code from your mailbox and send one chat message? | card | access | F263 stays in review | - |
| F266 | Open a join link with a new work address and the code from your mailbox? | card | access | F266 stays in review | - |
| F267 | Link your two Beyon addresses on pilot with a real code? | card | access | The ticket stays in review | - |
| F284 | Do answers that differ only from source data drift count as worse? | closed - the agent can decide | - | the judge marks them 'data changed' and they leave the score, listed in the report | How the eval judge scores data drift is a reversible technical choice. |
| F126 | Give one Anthropic API key for the last RAG line? | card | access | The ticket stays blocked, and nothing else waits on it | - |
| F128 | Can a payer account admin turn on the cost tags Environment and Model? | card | people | The ticket stays blocked, and nothing else waits on it | - |
| F136 | An Oracle APEX 26.1 instance on OCI | closed - dead | - | the ticket stays blocked; nothing else waits on it | Duplicate: one OCI tenancy serves this need. The card on F157 asks for it and names this ticket. |
| F138 | An Oracle APEX URL region on OCI | closed - dead | - | the ticket stays blocked; nothing else waits on it | Duplicate: one OCI tenancy serves this need. The card on F157 asks for it and names this ticket. |
| F141 | An Azure Bot registration in a Teams tenant with a test user? | card | access | The ticket stays blocked, and nothing else waits on it | - |
| F153 | An Entra test tenant for the sign-in and SCIM checks? | card | access | The tickets stay blocked, and nothing else waits on them | - |
| F154 | An Entra tenant with SCIM provisioning | closed - dead | - | the ticket stays blocked; nothing else waits on it | Duplicate: the Entra test tenant card on F153 now holds this need too. |
| F156 | An OCI tenancy for an oci-secrets client, or your word that the External Secrets route is enough | closed - dead | - | the ticket stays blocked; nothing else waits on it | Duplicate: the OCI card on F157 now holds this need and its choice. |
| F157 | An OCI tenancy (OKE, APEX, secrets) and your word to run pulumi up? | card | access | The tickets stay blocked, and I run no pulumi up | - |
| Q1 | Go on with the rest of the Beyon Cyber milestone (M49)? | closed - dead | - | stop after the domain move; nothing in M49 starts without your word | The session that asked ended. D285 (2026-11-18) set the order of the infra work after that. |
| Q2 | Approve the plan for the 17 Nov meeting fixes? | closed - dead | - | - | D284 and D287 (2026-11-18 and 2026-11-19) record the approval and the pilot release of the meeting fixes. |
| Q3 | All workspaces: layout A or B, which pages widen, admin access? | closed - dead | - | layout A, agents and systems only, open only where a member | D302 and D303 (2026-11-26) record the user's answer: layout A and the admin rules. |

## atlas-platform

11 old questions: 11 cards, 0 closed - dead, 0 closed - the agent can decide.

| Item | Question | Result | Reason | Default | Why it closed |
|---|---|---|---|---|---|
| C002 | Which production error service, and which operator gets the alerts? | card | people | I add no alert service, and the ticket stays open | - |
| C003 | Get the approved terms of service text from Vivid? | card | people | I put no terms page on the site, and the ticket stays open | - |
| C004 | Get the approved privacy policy text from Vivid? | card | people | I put no privacy page on the site, and the ticket stays open | - |
| C005 | Approve the public data deletion instructions? | card | people | I put no deletion page on the site, and the ticket stays open | - |
| C007 | Approve the acceptable use and messaging policy? | card | people | I put no policy page on the site, and the ticket stays open | - |
| C012 | Resolve the GitHub Actions billing restriction so CI can run? | card | money | CI stays off, and the ticket stays open | - |
| C013 | Revoke the exposed Dokploy API key and install a new one? | card | access | The old key stays, and the ticket stays open | - |
| F016 | Who owns the Meta webhook secret: each merchant, or one shared Meta app? | card | direction | I build no reply capture, and the ticket stays open | Not sure: D004 excludes a shared app secret, so the answer can be clear. But each merchant then needs its own Meta app, and that is a product choice. |
| F018 | Who owns the Meta rate updates, and which billing currency? | card | people | I keep the fixture rates and show no real rate, and the ticket stays open | - |
| F019 | Which transactional email provider and sending address? | card | money | I do not add a mail provider, and the ticket stays open | - |
| F031 | Can an unverified merchant send campaigns? | card | direction | I build nothing on this ticket until you answer | - |

## Madhoobing-harness

8 old questions: 6 cards, 1 closed - dead, 1 closed - the agent can decide.

| Item | Question | Result | Reason | Default | Why it closed |
|---|---|---|---|---|---|
| C015 | Go to set up Beyon Contracts on the cloud runner (production IAM and deploy key)? | card | no-undo | I do not start it, and I make no cloud change | - |
| C034 | Yes for each clean-up group of the unused harness clones (Push, Pack, Delete)? | card | no-undo | I do not remove any folder, and every folder stays as it is | - |
| C047 | Approve the memory clean-up proposals of 4 projects? | card | direction | No memory line changes | Not sure: A retire or merge of memory is reversible with git, but it changes the user's product decisions. I kept it as a card. |
| F063 | Start one red-team-review run on atlas-platform (only the user starts it)? | card | limit | I do not start the skill, and the ticket stays open until the report exists | - |
| F116 | Try the notification banner one time and say if a click opens the project? | card | access | The ticket stays open | - |
| F125 | Select the lint rules after the pilot | closed - the agent can decide | - | the lint stays installed in the harness repository only, with no rule changed | A choice of lint rules is a reversible technical choice. The pilot record is in .factory/artifacts/F125/lint-baseline.md. |
| F017 | Promote the nine Orbit branches in review to production? | card | no-undo | I do not merge or deploy them, and the branches stay in review | Not sure: This wait is from September. I did not check if the nine branches still merge cleanly. |
| Q3 | Install the app package of version 48? | closed - dead | - | wait for your go | The harness is at version 80 now. The package of version 48 is old. |

## agentic-infra

5 old questions: 4 cards, 1 closed - dead, 0 closed - the agent can decide.

| Item | Question | Result | Reason | Default | Why it closed |
|---|---|---|---|---|---|
| C001 | Make two scoped GitHub tokens and paste them? | card | access | I keep the current token and work on other tickets | - |
| F034 | Ask Beyon IT for two Entra app registrations, or give a contact? | card | people | I keep the email-code sign-in and the emergency sign-in | - |
| F035 | Which Beyon domain for app links, and who in Beyon IT adds the DNS records? | card | people | I keep the sslip.io links | - |
| F036 | CloudFront and AWS WAF need the Beyon domain first | closed - dead | - | internet apps stay on sslip.io with no web firewall; outbound rules, TLS 1.2 and the office list are live | Duplicate: the same domain question waits on F035. One answer unblocks both. |
| F037 | Who in Beyon IT owns the SIEM, and which way do they connect it? | card | people | The audit log stays in CloudWatch Logs only | - |

## agentic-ctrl

2 old questions: 1 cards, 0 closed - dead, 1 closed - the agent can decide.

| Item | Question | Result | Reason | Default | Why it closed |
|---|---|---|---|---|---|
| F002 | Does the 50 USD no-approval limit count each key or the total of one person? | closed - the agent can decide | - | count the total of the active keys of one person | The safer rule closes a proven bypass and is easy to change later. |
| F007 | Create a GitHub OAuth app for CTRL and name the CTRL host? | card | access | I keep local runs on the fake GitHub, and I do not deploy CTRL | - |

## beyonway-surf

1 old questions: 0 cards, 0 closed - dead, 1 closed - the agent can decide.

| Item | Question | Result | Reason | Default | Why it closed |
|---|---|---|---|---|---|
| F012 | Keep the Mac awake and on power, then say continue | closed - the agent can decide | - | rerun the Claude R6 review, then plan fix round 7 from both R6 reports | Not a question. The agent can keep the Mac awake itself (caffeinate) and run the review again. |

## igrafx-trial

1 old questions: 1 cards, 0 closed - dead, 0 closed - the agent can decide.

| Item | Question | Result | Reason | Default | Why it closed |
|---|---|---|---|---|---|
| C011 | Get the client inputs for the live identity, delivery and source retirement tests? | card | people | I do not start the live tests, and the ticket stays open | - |

## Open a closed question again

Run the command in the project of the question. Use one of the 7 reasons: money, access, no-undo, people, direction, look, limit.

A question on a ticket:

```
./factory ticket wait <ticket id> "<the question>" --needs <reason> --context "<what the work is>" --tried "<what you tried>" --default "<what occurs with no answer>"
```

A question with no ticket:

```
./factory ask "<the question>" --needs <reason> --context "<what the work is>" --tried "<what you tried>" --default "<what occurs with no answer>"
```

Then run `./factory questions` to write the question page again. The old text of each question is in the git history of its ticket file (`git log -p -- .factory/tickets/`), or in `.factory/state/questions.json` for a question with no ticket.
