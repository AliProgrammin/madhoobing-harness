set -eu
gzip -dc /tmp/M9-harness-security.bundle.gz > /tmp/M9-harness-security.bundle
chmod 644 /tmp/M9-harness-security.bundle
sudo -u ubuntu git -C /home/ubuntu/projects/madhoobing-harness fetch /tmp/M9-harness-security.bundle HEAD
sudo -u ubuntu git -C /home/ubuntu/projects/madhoobing-harness merge --ff-only FETCH_HEAD
install -m 0755 /home/ubuntu/projects/madhoobing-harness/factory-bridge/orbit-release /usr/local/bin/orbit-release
sudo -u ubuntu bash -lc 'cd /home/ubuntu/projects/madhoobing-harness/madhoobing-harness-ui && npm ci && npm run typecheck && npm test && npm run build && npm audit --omit=dev --audit-level=low'
systemctl restart harness-ui
curl -fsS --retry 10 --retry-delay 2 --retry-connrefused -o /dev/null -w 'local_harness_http=%{http_code}\n' http://127.0.0.1:8080/login
sudo -u ubuntu git -C /home/ubuntu/projects/madhoobing-harness rev-parse HEAD
