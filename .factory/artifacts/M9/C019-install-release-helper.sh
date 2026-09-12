set -eu
install -m 0755 /tmp/M9-orbit-release-reviewed /usr/local/bin/orbit-release
sha256sum /usr/local/bin/orbit-release
/usr/local/bin/orbit-release --help >/dev/null
