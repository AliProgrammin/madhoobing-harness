set -eu
cd /home/ubuntu/projects/madhoobing-harness
test "$(sudo -u ubuntu git rev-parse HEAD)" = "fec8da1d3bb61d989d2da0015d541876a175372c"
test -z "$(sudo -u ubuntu git status --short --untracked-files=no)"
sudo -u ubuntu git fetch /tmp/M9-final.bundle HEAD:refs/remotes/m9/final
sudo -u ubuntu git merge --ff-only refs/remotes/m9/final
printf 'head=%s\n' "$(sudo -u ubuntu git rev-parse HEAD)"
systemctl is-active harness-ui factory-sessions factory-bridge factory-ttyd
curl -fsS -o /dev/null -w 'harness=%{http_code}\n' http://127.0.0.1:8080/login
curl -fsS -o /tmp/M9-final-preview.html -w 'orbit-preview=%{http_code}\n' http://127.0.0.1:3000/login
grep -o '<title>[^<]*' /tmp/M9-final-preview.html | head -1
