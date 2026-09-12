set -eu
sudo -u ubuntu sh -lc 'cd /home/ubuntu/projects/orbit && ls -ld node_modules node_modules/tw-animate-css node_modules/ldapts && readlink -f node_modules/tw-animate-css && test -f node_modules/tw-animate-css/package.json && node -p "require.resolve(\"tw-animate-css/package.json\")" && node -p "require.resolve(\"ldapts\")"'
