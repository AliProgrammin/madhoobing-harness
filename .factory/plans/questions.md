# Questions for you - Madhoobing-harness

7 questions wait for you.

:::question
[426i] How do I clean up the 34 unused harness copies on this Mac?

**About:** Clean up unused harness clones - pack, then delete group by group

**Why this needs you:** it deletes data, changes a live app, or sends a message to other people, and that cannot be undone.

**What is going on:** This Mac has 34 old copies of the harness repository that no project uses. They take disk space and add noise to each search. One copy, factory-todo, has 3 commits that are on no server.

**What I tried:** I listed each folder with its size and its unpushed commits. The list is in the ticket.

**If you do not answer:** nothing occurs. The agent does not do it, does other work, and this card stays here until you answer.

**Why I recommend "Push, pack, then delete":** the archive keeps a full copy of each folder, so no work is lost

- [ ] Push, pack, then delete - I push the 3 commits, pack every copy into one archive file, then delete the folders
- [ ] Push and pack only - I push and make the archive, and the folders stay
- [ ] Leave them - nothing changes
- [ ] Not yet - this ticket is parked until you open it

Recommended: Push, pack, then delete

:::

:::question
[a10e] Do I apply the 30 memory clean-up proposals in 4 projects?

**About:** Run the session review on the 4 projects above the memory target

**Why this needs you:** it decides what the product does or who it is for.

**What is going on:** The memory files of 4 large projects are above their size target, so agents can miss an old decision. I wrote 30 proposals: retire a line, merge two lines, or move a line to a skill. A merge keeps each fact.

**What I tried:** The 4 proposal pages exist: .factory/plans/memory-cleanup-2026-12-03.md in docker-manged-agent, Agentic-lab, orlan-claude and this repository.

**If you do not answer:** the agent waits 3 days, then takes this default - no memory line changes. You can change it after that.

**Why I recommend "Apply all 30":** each change is a git commit, so you can undo any single line later

- [ ] Apply all 30 - I apply them and list each change in my report
- [ ] Show me first - I open the 4 proposal pages for your review
- [ ] Leave the memory - no line changes
- [ ] Not yet - this ticket is parked until you open it

Recommended: Apply all 30

:::

:::question
[4b33] Will you start one red-team review run on atlas-platform, or do I close the roll-out without it?

**About:** Roll the new harness out to the 8 harness projects

**Why this needs you:** it bends a limit or a rule that you set.

**What is going on:** The red-team review skill attacks a project as an outside reviewer and writes a report. Its text says that only you can start it. The harness roll-out needs one real run to prove that the skill still works.

**What I tried:** The skill is installed in atlas-platform. Its text forbids an agent to start it, so I did not.

**If you do not answer:** nothing occurs. The agent does not do it, does other work, and this card stays here until you answer.

**Why I recommend "I start it":** it takes you one command, and the rule that only you start it stays

- [ ] I start it - you type /red-team-review in an atlas-platform session, and I read the report and close the work
- [ ] Let an agent start it - I change the skill text so that an agent can start it when you ask
- [ ] Close without it - I close the roll-out on the other proofs
- [ ] Not yet - this ticket is parked until you open it

Recommended: I start it

:::

:::question
[6egr] How do we prove the banner that shows when an agent waits for you?

**About:** The app notifies you when an agent waits, and the notification opens that session

**Why this needs you:** it needs an account, a token or a login that only you can give.

**What is going on:** The app shows a macOS banner when an agent waits for your answer, and a click on it opens that project. The tests prove the logic, but nobody saw a real banner on this Mac.

**What I tried:** The app tests pass. A headless test cannot see a macOS banner.

**If you do not answer:** the agent waits 3 days, then takes this default - the ticket stays open. You can change it after that.

**Why I recommend "Agent tries first":** it needs no time from you, and your check stays the fallback

- [ ] Agent tries first - I drive this Mac with agent-desktop to see and click the banner, and ask you only if that fails
- [ ] You test it - I give you one command, and you tell me if the banner showed and the click opened the project
- [ ] Close on the tests - the ticket closes without a real banner check
- [ ] Not yet - this ticket is parked until you open it

Recommended: Agent tries first

:::

:::question
[7mz2] Do I put the 9 reviewed Orbit changes live, and switch its bridge to the instant signal?

**About:** Orbit's ten remaining gaps, built by the factory itself

**Why this needs you:** it deletes data, changes a live app, or sends a message to other people, and that cannot be undone.

**What is going on:** Orbit is the service that turns factory work items into builds. 9 changes passed review, each on its own branch, but none is live. The bridge checks for work once a minute, and the instant signal (a webhook) is ready.

**What I tried:** Each branch passed its review. The same deploy method (an ARM image built on this Mac) worked one time before.

**If you do not answer:** nothing occurs. The agent does not do it, does other work, and this card stays here until you answer.

**Why I recommend "Deploy only":** you get the 9 fixes now, and the bridge switch is a second risk that is easier to check alone

- [ ] Deploy only - I merge and deploy the 9 changes, and the bridge keeps its 1-minute check
- [ ] Both - I deploy the 9 changes, then switch the bridge to the webhook
- [ ] Neither - the 9 branches stay in review
- [ ] Not yet - this ticket is parked until you open it

Recommended: Deploy only

:::

:::question
[6wy1] Do I narrow the rule that hides credential words on question cards?

**About:** A card hides a normal word as [hidden] when the word matches a value in the credentials file

**Why this needs you:** it bends a limit or a rule that you set.

**What is going on:** Cards hide each word that matches a value in the credentials file. The rule also takes plain words from the prose of that file, so cards showed [hidden] for words such as account and session.

**What I tried:** Helper agents saw it in 3 projects. I read the code: a value needs only 6 characters, and prose lines count as values.

**If you do not answer:** nothing occurs. The agent does not do it, does other work, and this card stays here until you answer.

**Why I recommend "Narrow it":** real keys stay hidden, and normal words come back on the cards

- [ ] Narrow it - only values on key: value lines count, never words from prose
- [ ] Keep it - the rule stays as it is
- [ ] Not yet - this ticket is parked until you open it

Recommended: Narrow it

:::

:::question
[7u21] May I set up Beyon Contracts on the production cloud runner, with a new access rule and a deploy key?

**About:** Set up Beyon Contracts on the cloud runner for production deployment

**Why this needs you:** it deletes data, changes a live app, or sends a message to other people, and that cannot be undone.

**What is going on:** Beyon Contracts must deploy to production from the cloud runner (AWS account 879381253378, eu-west-1, runner i-0818afbc262c8dc99). The deploy fails today: the GitHub sign-in to AWS has no access rule and the runner has no deploy key.

**What I tried:** The plan is written. I made no cloud change. The failing deploy log shows the missing access rule.

**If you do not answer:** nothing occurs. The agent does not do it, does other work, and this card stays here until you answer.

**Why I recommend "Go, with a review step":** a wrong access rule in production is hard to see later, so you check each change before it is live

- [ ] Go, with a review step - I write each access change, show it to you, and apply it only after your OK
- [ ] Go now - I make the access rule and the deploy key in one session, then report each change
- [ ] Not now - no cloud change, and the production deploy stays broken
- [ ] Not yet - this ticket is parked until you open it

Recommended: Go, with a review step

:::
