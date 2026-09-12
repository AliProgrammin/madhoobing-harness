set -eu
if [ ! -f /home/ubuntu/projects/orbit-C016/.factory/tickets/todo/C001-release-the-approved-orbit1-title.md ]; then
  sudo -u ubuntu bash -lc 'cd /home/ubuntu/projects/orbit-C016 && ./factory ticket new "Release the approved Orbit1 title" --type chore'
fi
install -o ubuntu -g ubuntu -m 0644 /tmp/M9-C019-orbit-ticket.md /home/ubuntu/projects/orbit-C016/.factory/tickets/todo/C001-release-the-approved-orbit1-title.md
sudo -u ubuntu bash -lc 'cd /home/ubuntu/projects/orbit-C016 && ./factory memory add "Orbit1 production title release" "Ali approved the title-only e07c353 release to the existing Orbit production app service. Use the checked orbit-release command with baseline orbit-prod-app:11. Preserve data, IAM, DNS, worker, and collaboration services."'
sudo -u ubuntu bash -lc 'cd /home/ubuntu/projects/orbit-C016 && ./factory ticket move C001 in-progress'
