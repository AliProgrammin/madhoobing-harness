set -eu
cd /home/ubuntu/projects/orbit
printf 'head=%s\n' "$(sudo -u ubuntu git rev-parse --short HEAD)"
printf 'status='; sudo -u ubuntu git status --short
sudo -u ubuntu npm ls tw-animate-css --depth=0
stat -c '%U:%G %a %n' node_modules node_modules/tw-animate-css node_modules/tw-animate-css/package.json
sed -n '1,100p' node_modules/tw-animate-css/package.json
