set -eu
cd /home/ubuntu/projects/orbit-C016
./factory ticket move C001 done
./factory report --ticket C001 \
  "Release the approved Orbit1 title." \
  "Orbit1 is live, healthy, and uses the approved title-only source." \
  "The app service is stable. The worker and collaboration services did not change."
./factory goal done "Released the approved Orbit1 title and proved the production service."
sudo -u ubuntu git status --short
