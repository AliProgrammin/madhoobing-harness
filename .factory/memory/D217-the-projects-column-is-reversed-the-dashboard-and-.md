### D217 - 2026-12-03 - The projects column is reversed: the dashboard and the old workspace layout are back

On 2026-12-03 the user did not like the projects column and said to reverse the UI and keep the other features. Commit 5235614 reverts 3423e20, f7faabb and d54b40c. The notification (F116), harness versions 73 to 78 and Interrogator stay. The 2 lines of the app in the herdr config are removed. Do not bring the column back without a new mock that the user approves.

Supersedes: D214
