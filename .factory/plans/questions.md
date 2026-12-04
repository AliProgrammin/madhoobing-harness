# Questions for you - Madhoobing-harness

6 questions wait for you.

:::question
Set up Beyon Contracts on the cloud runner for production deployment: C015 changes IAM permissions and adds a deploy key on production account 879381253378. Do you say go to start it in a session for that goal?

Beyon Contracts is an app that must run on the cloud runner in production. The set-up changes access rules in the production AWS account and adds a key that can deploy. A wrong access rule in production is hard to see and to reverse, so the work starts only in its own session, on your word.

Tried: The ticket and its plan are written. No cloud change was made.

With no answer: No - I do not start it, and I make no cloud change

- [ ] Yes - I start this work in its own session, change the access rules, add the deploy key, and show you each change before it goes live
- [ ] No - I do not start it, and I make no cloud change
- [ ] Not yet - this ticket is parked until you open it

:::

:::question
Clean up unused harness clones - pack, then delete group by group: Do you say yes for each clean-up group of the unused harness clones (Push, Pack, Delete)? A delete cannot be undone.

This Mac has old copies of the harness repository that nobody uses. They take disk space and confuse the search. The clean-up has 3 groups: push what has commits that are not on GitHub, pack the others into one archive file, then delete the folders. A deleted folder does not come back.

Tried: The list of folders with their size and their unpushed commits is in the ticket.

With no answer: I do not remove any folder, and every folder stays as it is

- [ ] Push and pack, then delete - I push each copy that has commits, pack the others into one archive, and delete the folders after both passed
- [ ] Push and pack only - nothing is deleted, and the folders stay on the disk
- [ ] Not yet - this ticket is parked until you open it

Recommended: Push and pack only - nothing is deleted, and the folders stay on the disk
:::

:::question
Run the session review on the 4 projects above the memory target: Do you approve the memory clean-up proposals of the 4 large projects: 30 cards in 4 plan files named memory-cleanup-2026-12-03.md?

The memory of 4 large projects is above its target, so agents can miss an old decision. An agent read each memory and wrote 30 proposals: lines to retire, to merge, or to move to a skill. A merge keeps each fact. No memory line changed. The proposals are on 4 pages, one for each project.

Tried: The 4 pages exist: .factory/plans/memory-cleanup-2026-12-03.md in docker-manged-agent, Agentic-lab, orlan-claude and this repository.

With no answer: No memory line changes

- [ ] Show me the 4 pages - I open them one by one in the review page, and you answer each proposal
- [ ] Apply only the exact duplicates - I retire lines that repeat another line word for word, and the other proposals stay open
- [ ] Drop the proposals - no memory line changes, and the 4 projects stay above the target
- [ ] Not yet - this ticket is parked until you open it

Recommended: Show me the 4 pages - I open them one by one in the review page, and you answer each proposal
:::

:::question
Roll the new harness out to the 8 harness projects: Can you start one red-team-review run on atlas-platform? The skill text says that only the user starts that skill.

The red-team review is a skill that attacks a project as an outside reviewer and writes a report. Its own text says that only you can start it, so no agent starts it. The harness needs one real run on atlas-platform to prove that the skill works after its last change.

Tried: The skill is installed. An agent cannot start it: its text forbids that.

With no answer: No - I do not start the skill, and the ticket stays open until the report exists

- [ ] Yes - You type /red-team-review in a session of atlas-platform. I then read the report and close this work
- [ ] No - I do not start the skill, and the ticket stays open until the report exists
- [ ] Not yet - this ticket is parked until you open it

:::

:::question
The app notifies you when an agent waits, and the notification opens that session: Can you try the banner one time? Run ./factory ask "Banner test" --needs look --default "none" --context "test" in a project that is not on the screen. Then say if a banner showed and if a click opened that project.

The app shows a macOS banner when an agent has no work left without your answer. The tests prove the logic. Nobody saw a real banner on your screen, and nobody proved that a click on it opens the correct project. Only a person at this Mac can see that.

Tried: The app tests pass. A headless test cannot see a macOS banner.

With no answer: No - The ticket stays open

- [ ] Yes - I give you one command to run in a project that is not on the screen. You tell me if the banner showed and if a click opened that project
- [ ] No - The ticket stays open
- [ ] Not yet - this ticket is parked until you open it

:::

:::question
Orbit's ten remaining gaps, built by the factory itself: Can I promote the nine Orbit branches in review to production (ORBIT-1, 3, 4, 5, 6, 7, 8, 9, 10)? I merge them into main and deploy them as ORBIT-C003 was deployed: an ARM image built on this Mac, pushed, services rolled. Then the bridge changes from polling to the webhook.

Orbit is the service that lets the factory build its own work items. 9 of its changes are built and reviewed, each on its own branch. They are not live. This step merges them and puts them on the live service, and then the connection changes from one request each minute to an instant signal.

Tried: Each branch passed its review. The same method worked one time before.

With no answer: No - I do nothing, and the 9 branches stay in review

- [ ] Yes - I merge the 9 branches, build the image on this Mac, put it on the live service, and change the connection to the instant signal
- [ ] No - I do nothing, and the 9 branches stay in review
- [ ] Not yet - this ticket is parked until you open it

:::
