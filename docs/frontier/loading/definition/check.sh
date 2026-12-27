#!/bin/sh
# Checks the definition and its theorems with AnTT. No Rattle build and no Bazel.
#
#   ANTT=/path/to/antt docs/frontier/loading/definition/check.sh
#
# RATTLE names the Rattle checkout (default: the one beside this repository). ANTT names the checker
# (default: the one that the checkout built).
set -eu
here=$(cd "$(dirname "$0")" && pwd)
repo=$(dirname "$(git -C "$here" rev-parse --path-format=absolute --git-common-dir)")
rattle=${RATTLE:-$repo/../rattle}
antt=${ANTT:-$rattle/rattle/build/cargo/x86_64-unknown-linux-musl/release/antt}
project=$(mktemp -d)
trap 'rm -rf "$project"' EXIT
cp -r "$here/src" "$project/src"
cat > "$project/antt-project.json" <<JSON
{"name": "loading", "mounts": {"std": "$rattle/antt/lib", "native": "$rattle/antt/lib/native"}, "native-extensions": ["nat"]}
JSON
cd "$project"
"$antt" check -j 2 --process-memory 4GiB --no-cache src
