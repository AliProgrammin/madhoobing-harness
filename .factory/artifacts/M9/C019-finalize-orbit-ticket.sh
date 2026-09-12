set -eu
install -o ubuntu -g ubuntu -m 0644 /tmp/M9-C019-orbit-ticket-complete.md /home/ubuntu/projects/orbit-C016/.factory/tickets/in-progress/C001-release-the-approved-orbit1-title.md
install -o ubuntu -g ubuntu -m 0644 /tmp/M9-C019-orbit-production.md /home/ubuntu/projects/orbit-C016/.factory/artifacts/C001-orbit-production.md
sudo -u ubuntu bash -lc 'cd /home/ubuntu/projects/orbit-C016 && ./factory ticket checks C001 "orbit-release deploy e07c353 with baseline orbit-prod-app:11 - exit 0" "ECS app task 13 stable on ARM64 fixed digest with npm run start" "public login, health, and readiness - HTTP 200" && ./factory ticket evidence C001 .factory/artifacts/C001-orbit-production.md "The source, image, rollout, service, and public endpoint proof" && ./factory ticket move C001 in-review'
