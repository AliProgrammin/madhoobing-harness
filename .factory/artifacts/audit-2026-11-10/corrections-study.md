# Corrections study: why the agents disappoint

Date: 2026-11-11. Window: 2026-10-12 to 2026-11-11 (30 days). Read-only study.

## 1. Coverage and method

- Source: main-session JSONL files in `~/.claude/projects` (personal account) and
  `~/.claude-work/projects` (work account). 152 files had a change in the window. Subagent
  folders were not read.
- Human message = a `user` line with `origin.kind = human`, not meta, not a tool result, not a
  task notification, not a hook text, not a compact summary. SDK probe sessions (19 messages)
  are excluded. Slash commands with no arguments are excluded.
- **1,627 human messages** in 21 project slugs. 1,113 personal account, 514 work account.
- Step 1: I read the first 150 characters of all 1,627 messages. Step 2: I selected 258
  candidates (212 by reading, 46 more by a keyword filter on the text after character 150).
  Step 3: I read each candidate with the last assistant text before it (about 480 characters).
- **168 messages are classified as real corrections** (10.3 per 100 human messages). 90
  candidates were not corrections (new requests, status questions, edits to the user's own text).

### Limits

- One reader, one pass. A second reader would move some items between modes, mostly between
  "wrong assumption", "poor communication" and "quality not good enough".
- I saw only the last 480 characters of the assistant text. A cause earlier in the turn is not
  visible.
- A message that looks like a new request can be a silent correction. The count of 168 is a
  lower limit.
- Screenshots are not read. Many corrections point at an image.
- Some messages appear two times in the logs (queued and typed). They inflate the 1,627 by
  less than 1%.
- Correlation is not cause. The project mix changed in the last week (two new infrastructure
  projects). The period numbers are small.

### Human messages and corrections per project

| Project slug (short) | Harness files (`.factory`) | Human msgs | Corrections | Per 100 |
|---|---|---|---|---|
| beyon-graphify (slides, video, email, admin) | no | 454 | 45 | 9.9 |
| case-hackathon | no | 196 | 24 | 12.2 |
| orbit | no at this path | 195 | 24 | 12.3 |
| orlan-claude | yes, v30 | 178 | 19 | 10.7 |
| agentic-lab + Agentic-lab | yes, v30 | 152 | 11 | 7.2 |
| docker-manged-agent | yes, v28 | 79 | 10 | 12.7 |
| Madhoobing-harness | yes | 73 | 6 | 8.2 |
| igrafx-trial | yes, v28 | 67 | 8 | 11.9 |
| managed-madhoob-software | no | 53 | 8 | 15.1 |
| home folder (`-Users-alihussain`) | no | 43 | 2 | 4.7 |
| report-drafter | no | 43 | 3 | 7.0 |
| vividing-gsd | no | 35 | 2 | 5.7 |
| madhoob | no | 18 | 4 | 22.2 |
| docker-eks-agent | no | 16 | 2 | 12.5 |
| other (5 slugs) | - | 25 | 0 | 0 |
| **Total** | | **1,627** | **168** | **10.3** |

The "harness files" column is a check for a `.factory` folder today. It does not prove which
agreement version a session read on a given day.

## 2. Failure modes, ranked

| # | Failure mode | Count | Share |
|---|---|---|---|
| 1 | Wrong assumption or misread intent | 34 | 20% |
| 2 | Said done or working, and it was not | 28 | 17% |
| 3 | Poor communication: too long, unclear, too technical | 20 | 12% |
| 4 | Handed work to the human that the agent could do | 16 | 10% |
| 5 | Output quality not good enough (UI, slides, video, images) | 14 | 8% |
| 6 | Waited for a "go" or asked when no approval was necessary | 13 | 8% |
| 7 | Too slow, too much ceremony | 7 | 4% |
| 8 | Did less than asked, missed an item | 6 | 4% |
| 9 | Ignored or forgot an earlier instruction or decision | 5 | 3% |
| 10 | Wrong tool for the job | 5 | 3% |
| 11 | Stopped early, the user had to push | 4 | 2% |
| 12 | Over-caution with credentials | 4 | 2% |
| 13 | Machine load, clean-up, too many agents | 4 | 2% |
| 14 | Did more than asked | 3 | 2% |
| 15 | Asked a question it could answer itself | 2 | 1% |
| 16 | Other | 3 | 2% |

**The autonomy group** (modes 4, 6, 11, 12, 15) is 39 corrections, 23%. As one group it is the
largest. Under-caution (a destructive or external action without a question): 0 corrections
found.

Side signals, counted by pattern and not classified:

| Signal | Count |
|---|---|
| Status questions ("what is the situation", "is it still running", "how long") | 65 (25 in orbit) |
| The user reports a manual step ("done", "aws logged in", "i pasted it") | 46 |
| The user interrupted the agent or rejected a tool call | 26 |
| The laptop is hot or slow | 11 |
| The last assistant text before a human message ends with a request for a go or a choice | 324 of 1,504 (22%) |
| The last assistant text asks the human to do a step | 154 of 1,504 (10%) |

## 3. The top 6 in detail

### 3.1 Wrong assumption or misread intent (34)

The agent answered a different question, or made a deliverable in a direction the user did not
want. 12 of 34 are in beyon-graphify (slides, emails, video scripts).

| Human words | Project, date | What the agent did before |
|---|---|---|
| "no i mean the syc between the data from igrafx are we pulling the new changes there ?" | igrafx-trial, 10-26 | The user asked "do we have the sync?". The agent wrote a plan for AD and SCIM user sync. |
| "no i wnat the their id not first name last name" | orbit, 10-22 | The agent made 6 email addresses from a `firstname.lastname` pattern and changed them in production. It called this a risk in its own report. |
| "i don't want github actions , or anything like that" | docker-manged-agent, 11-10 (again in managed-madhoob-software, 11-11) | The agent built CI on GitHub Actions without a question. The user wanted a solution that runs on any computer. |

Other examples: a script written when the user wanted to think together (Madhoobing-harness,
10-20), development on the laptop when the product idea was "build in AWS" (docker-manged-agent,
11-10), a reference deck copied too literally (Agentic-lab, 11-03).

**Harness:** a rule exists. `AGENTS.md` line 116: "State your assumptions. When a request has
several meanings, show all of them and let the user choose." `~/.claude/CLAUDE.md` line 14 says
the same. Why it is weak:
- It is in a section named "Think before coding". Most of these cases are not code: a status
  question, an email, a slide, a video.
- Lines 97-100 and 105 push the other way: "Take a default... and continue". The agent takes the
  default silently and the stated assumption comes at the end of a long report, after the work.
- No mechanism. Nothing makes the agent restate a short, typed-in-a-hurry request before it
  spends an hour on it.
- For "what is X / do we have X" questions there is a gap: no rule says to answer the literal
  question in one line first.

### 3.2 Said done or working, and it was not (28)

The user opens the result and finds a defect. 6 in orbit, 6 in orlan-claude, 6 in
case-hackathon.

| Human words | Project, date | What the agent did before |
|---|---|---|
| "man what is the situaion? are we going to make it work or not?" | orbit, 11-01 | "Fix round 10 has made its changes and is running the integration tests." Ten fix rounds with blind checks, and the board still did not match Jira. |
| "man the diagrams are still bad like they explainer ones don't make sense in prod" | orlan-claude, 10-26 | The agent reported three tickets with "The tests pass" and asked the user to do the live check. |
| "man there is still these errors [Image] we want everything ... human readable" | case-hackathon, 10-30 | "Live: the themed app ... Smoke test ALL PASS. Tests 617/617." |

Also: "why don't stop until u verify that it works 100%" (orbit, 11-01), and "man why are we
getting these errors? and mistakes and things?" (orbit, 11-01). In case-hackathon a second AI
audit found a prompt injection in the pushed repo after the agent said the submission was ready.

**Harness:** rules exist and are long. Line 167: "After you build it, run it, call the endpoints
and read the output." Line 244: "A check is green only after you ran the command and saw exit
code 0." Line 264: "In an end-to-end test, look hard at the UI." Agents do follow line 244: the
reports are full of test counts. Why the outcome still fails:
- "Green" is defined as an exit code (line 244). It is not defined as "the user's outcome is
  visible on the environment the user will open". Line 197 says that, but only for how to write
  a "Done when" line.
- The agent hands the last check to the user ("Waiting on you: test it in claude.ai"). No rule
  forbids that when the agent has the same access.
- Machine-load rules (lines 280 and 283) tell the agent to run less end-to-end. Blind
  verification is only at a boundary and "does not force you" (line 218).
- The verifier checks the requirements. In orbit the real need was "the board equals Jira". A
  side-by-side compare with the reference came only after the user asked for it.
- Orbit, case-hackathon and beyon-graphify have no `.factory` folder. These rules were possibly
  not in force there.

### 3.3 Poor communication (20)

Two kinds: the chat reply is too long or unclear (8), and a deliverable for people has too much
text or is too technical (12; 7 in case-hackathon).

| Human words | Project, date | What the agent did before |
|---|---|---|
| "so should i check it or not what is the order and what to chek , and be consicse" | orbit, 11-02 | A 6-step test list plus conditions, as the answer to "can I test now?". |
| "plz fix this i want minimum text to understand ... cuz im not gonna read all of that" | case-hackathon, 10-30 | A slide table with 4 columns of bug detail. |
| "this is too much infromation can't we just share with them the architecure" | agentic-lab, 10-25 | It opened a full target pack PDF when the user wanted one diagram and one request. |

**Harness:** partly a rule, partly a cause, partly a gap.
- The output style `simple-english.md` limits a sentence to 20 or 25 words. It has no limit for
  the full reply and no "answer first" rule. Short sentences in a 400-word report still fail.
- Cause: line 260-261, "list each command, its exit code, where it ran and what you did not
  check. Never cut a warning or a risk to keep a reply short." Lines 67-69 require a report with
  three lists and "Repeat those bullets in your reply." These rules make each reply long.
- Contradiction: `~/.claude/CLAUDE.md` line 4 says "Be exteremely concise".
- Gap: no rule for the reading level of a deliverable. `unslop` removes AI tells; it does not
  cut the amount of text or the jargon.

### 3.4 Handed work to the human (16)

11 of 16 are from 11-09 to 11-11, in the two new infrastructure projects.

| Human words | Project, date | What the agent did before |
|---|---|---|
| "why u cannot test this with playwright ? why do u need me/" | docker-manged-agent, 11-11 | "Type a key ... Click Save ... create one or two issues. Tell me 'data done'." A web form on the app the agent built. |
| "man u are in the talentiq codebase find the answers" | home folder, 11-10 | "To do that, I need these facts from you: 1. The AWS region. 2. Which AI/LLM service you use..." (classified as "asked what it could answer", same root). |
| "can u put the dns record or u need my help ?" | orlan-claude, 10-15 | "Waiting for you: ... 2. The DNS record `A mcp.dev -> ...`". The agent had DNS access. |

Also: "can you use the agent desktop ... make sure to fill it" (GitHub App form, 11-11), "this is
why u have a full mac not a vps" (sign-in on the second Mac, 11-08), three requests in a row for
`sbx login` before the agent found that sbx was not necessary (docker-manged-agent, 11-10).

**Harness:** gap, and two rules that cause it.
- Gap: no rule says "before you give a step to the user, try each tool you have: CLI, API,
  Playwright, desktop control. Name what you tried."
- Cause 1: `grill/SKILL.md` lines 31-36: "Collect all access before the handoff ... Put missing
  access ... into the user-question list." And `AGENTS.md` lines 67-68: the report must say "what
  needs the user". Both give the agent an approved place to put work for the human. A "Needs
  you" list is now in almost each report.
- Cause 2: `AGENTS.md` lines 317-319: "When the user tells you to, write a secret they pasted ...
  Without that word, tell the user where it belongs ... Never print a value". Agents extend this
  to "run this in your own Terminal so the value does not show in chat".
- Part of it is the model, not the harness: sign-in pages, payment forms and macOS security
  pop-ups.

### 3.5 Output quality not good enough (14)

7 in beyon-graphify (video, images, slides), 3 in orlan-claude (product UI), 2 in
case-hackathon.

| Human words | Project, date | What the agent did before |
|---|---|---|
| "this is so bad, i think we need to start phase by pahse ... im seeing differnet variations each time" | beyon-graphify, 10-25 | It built the full reel and opened the review page and the final video at one time. |
| "we need to fix the whole app man [Image], this is bad" | case-hackathon, 10-30 | A status list of helpers that still ran; no look at the screen. |
| "i think this is too genreic is there any other way we can do it?" | orlan-claude, 10-27 | It opened a sidebar mock with options A, B and C. |

**Harness:** a rule for UI, a gap for the rest.
- UI: `frontend-design` and `design-mock` skills exist, and line 264-265 says "Hold the surface
  you changed to pixel perfection." These are skills the agent must choose to read. The stop
  hook does not check that a screenshot was taken.
- Video, images, slides: no harness rule. These run on global skills (motion-film, slides).
  Gap: "show one cheap sample against the user's reference before you build the full thing".
  Most of these corrections came after a full build.

### 3.6 Waited for a "go" or asked without need (13)

| Human words | Project, date | What the agent did before |
|---|---|---|
| "which part of ur instrcutions tells u that u need my go to make mocks?" | orlan-claude, 11-07 | "There is no mock yet ... I did not start it, because I waited for your 'go'." |
| "wait u didn't deploy to staging ?" | agentic-lab, 11-02 | "That needs a staging deploy, and I deploy only after your yes." |
| "yes perfect, plz get the job done and deployed i will go to sleep so don't ask me anymore" | igrafx-trial, 10-27 | "I build no sound or picture until you approve the script". |

Also "what are u waiting for? what do we need?" (orbit, 10-26: the agent waited for a go to start
a read-only blind check) and "get the job done, no need for my approval" (docker-manged-agent,
11-11).

**Harness:** rules exist on both sides, and some cause the behavior.
- Against waiting: line 100 "Start the clear part of a request at once", line 101 "A mock is
  local and easy to undo. Build it at once, without approval" (added as version 28 after the
  11-07 complaint), line 97 "reversible choices are not questions".
- For waiting (cause): lines 172-176 send any work where "external state changes" or "several
  valid designs exist" to the full interview and plan cycle; line 183 "get one approval";
  line 239 "Do not create, delete, deploy or reconfigure external state unless the current
  ticket requires it"; `harness-cli/SKILL.md` line 147 "A user request or ticket must authorize
  the deployment target". A staging deploy and a production deploy get the same treatment.
- Cause outside the harness: `~/.claude/CLAUDE.md` lines 27-32: "Interview - clarifying questions
  first", "enter plan mode, present, wait for explicit approval", "Never skip straight to
  implementation", and line 14 "stop and name what's confusing". This file loads in each
  project. In the projects without `.factory` (beyon-graphify: "say 'work'"; orbit: "your
  go-ahead") it is the only source of the gate. In harness projects it contradicts lines 97-101.
- "Decide yourself holds for the session" (line 105) does not carry to the next session. The
  user said "don't ask me" 5 times in 4 projects.
- The `review-gates` skill is not enabled in any project I checked, so it is not the source.

## 4. Trend

| Period | Human msgs | Corrections | Per 100 |
|---|---|---|---|
| 10-12 to 11-02 (before v27) | 1,039 | 109 | 10.5 |
| 11-03 to 11-08 (v27 to v30 roll-out) | 324 | 29 | 9.0 |
| 11-09 to 11-11 (after) | 264 | 30 | 11.4 |

The total rate did not change in a way I can separate from noise. The mix changed:

| Mode, per 100 human msgs | Before | Roll-out week | After |
|---|---|---|---|
| Wrong assumption | 2.2 | 1.2 | 2.7 |
| Said done, was not | 1.9 | 1.9 | 0.8 |
| Poor communication | 1.7 | 0.3 | 0.4 |
| Quality not good enough | 1.3 | 0.3 | 0.0 |
| Waited for a go | 0.6 | 1.5 | 0.8 |
| Handed work to the human | 0.2 | 0.9 | 4.2 |

- Communication and quality corrections fell. The main reason is probably the work: the slide,
  video and hackathon-deck work was before 11-03.
- "Handed work to the human" rose from 2 to 11. All 11 are in docker-manged-agent,
  managed-madhoob-software and the home folder: AWS, GitHub App, domain purchase and sandbox
  set-up. The pattern count agrees: the share of assistant turns that end with a step for the
  human rose from 9% to 16%. The share that end with a request for a go fell from 22% to 18%.
- Projects: the range is 7 to 15 per 100 for projects with more than 50 messages. Harness
  projects (orlan-claude 10.7, agentic-lab 7.2, igrafx-trial 11.9, docker-manged-agent 12.7) are
  not clearly better or worse than non-harness projects (beyon-graphify 9.9, orbit 12.3,
  case-hackathon 12.2). The harness has not moved the correction rate in this data.
- Status questions: 65 in total, 25 in orbit. Long silent runs make the user ask.

## 5. The positive

Counted by pattern: 164 messages open with an approval ("yes", "go", "lets do it", "cont") and
49 contain praise ("perfect", "yessir this is it", "amazing", "i like").

What gets praise or a plain "yes" most often:

1. **Mocks and option pages.** "yes this is perfect implment", "yes sir like this approved",
   "yesssir this is perfect" (orlan-claude). A visible thing to react to is accepted fast.
2. **A recommendation with options.** "perfect lets do that the recomended thing", "yes i agree
   to all go". When the agent names its choice, the user says yes in one line.
3. **Plans shown as a page** (Lavish). "alright perfect lets do it" (Madhoobing-harness).
4. **Finished creative work after iterations.** "yessir this is it", "the video is great",
   "i think now it is really good" (beyon-graphify).
5. **Research and explanation.** About 300 messages are questions ("what is X", "explain").
   Almost none of the answers get a correction, except when they are too long.
6. **Operations done for him.** Open a file, create an account, add an IP, reconcile receipts:
   accepted without comment.

The pattern: the user accepts a concrete thing with a recommendation. He corrects a wall of
text, a request for a go with nothing to look at, and a "done" that he must test himself.

## 6. Harness changes that would prevent the most corrections

1. **One rule against handing work back, with a tool ladder.** "Before a step goes to the user,
   try the CLI, the API, Playwright and desktop control. A step for the user names what you
   tried and why it failed." Change the report field from "what needs the user" to "what only
   the user can do, and the proof". Let a secret that the user pasted be used at once. Targets
   modes 4, 12, 15 (22 corrections, and the mode that grows).
2. **Remove the approval contradiction.** Edit `~/.claude/CLAUDE.md` lines 14 and 25-32 so that
   they agree with "Questions and defaults", or delete that section there. In `AGENTS.md`,
   separate staging and dev deploys (no approval) from production (one approval). Store "decide
   yourself" in `.factory/config` so that it holds across sessions. Targets modes 6 and 11 (17).
3. **Redefine "done" as the user's outcome, seen by the agent.** "Done" needs the agent's own
   look at the live result on the named environment: a screenshot, or a compare with the
   reference system. The agent does not ask the user to do the first live check. After two
   failed fix rounds on one area, stop and redesign. Let the stop hook require an evidence file
   for a user-facing ticket. Targets mode 2 (28).
4. **Restate, then sample.** For a request with more than about 30 minutes of work, the first
   line of the reply is one sentence: "I understand: ...". For a deliverable (slide, video,
   email, UI), show one cheap sample against the user's reference before the full build. For a
   question, answer the literal question in the first line. Move the rule out of "Think before
   coding". Targets modes 1 and 5 (48).
5. **A length budget for replies.** Answer first. A default limit (for example 120 words) for a
   chat reply; details go to the ticket or the report file. Remove "Repeat those bullets in your
   reply" (line 69) and limit line 261 to real risks. Add a reading-level rule for deliverables:
   the audience and a maximum amount of text per slide or page. Add a short progress line on a
   timer for long runs, to cut the 65 status questions. Targets mode 3 (20).

Smaller items: a memory line per machine for tool choices (Brave, QuickTime, Higgsfield,
architecture-diagrams skill) would remove most of modes 9 and 10. The clean-up rule at lines
285-286 exists and was still missed ("did u close the local container?" - "No, I forgot"); a
stop-hook check for containers the session started would enforce it.
