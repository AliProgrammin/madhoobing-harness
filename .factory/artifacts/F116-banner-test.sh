#!/bin/bash
# F116 banner test: makes one real wait in learning-systems, then cleans up.
# Run it while the Harness app is open on a project other than learning-systems.
set -u
cd /Users/alihussain/Documents/Projects/learning-systems || exit 1
plan=.factory/plans/banner-test.md
printf '# Banner test\n\nThis page tests the wait banner of the Harness app. Send it to end the test.\n' > "$plan"
echo "Look for a macOS banner: learning-systems - a plan is ready for your review."
echo "Click it. The app must open learning-systems on this plan. Then send the page, or wait 5 minutes."
timeout 300 ./factory review "$plan" --no-open
rm -f /Users/alihussain/Documents/Projects/learning-systems/.factory/plans/banner-test.md
rm -f /Users/alihussain/Documents/Projects/learning-systems/.factory/plans/banner-test.md.review.json
echo "Test ended. The test plan is deleted."
