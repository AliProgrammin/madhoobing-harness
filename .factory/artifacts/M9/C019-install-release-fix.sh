set -eu
install -o root -g root -m 0755 /tmp/M9-orbit-release /usr/local/bin/orbit-release
sha256sum /usr/local/bin/orbit-release
