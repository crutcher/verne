#!/usr/bin/env bash
# Continue a successful run.sh --sample, using the staged archive.
set -euo pipefail
if [[ $# != 1 ]]; then
    echo 'usage: audit.sh STAGED_DIRECTORY' >&2
    exit 2
fi
here=$(cd "$(dirname "$0")" && pwd)
stage=$(realpath "$1")
checker=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
if [[ -z ${ANTT:-} && ! -x $checker ]]; then checker=antt; fi
checker=$(realpath "$(command -v "$checker")")
dest=$(mktemp -d "$stage/audit.XXXXXXXX")
echo "Working in $dest"
bun "$here/audit.ts" "$stage" "$dest/project"
cd "$dest/project"
ulimit -S -s 524288
while read -r mod; do
    if ! "$checker" check -j 1 --process-memory 5600MiB --step-limit 180000000 "src/$mod.antt" >"$dest/$mod.log" 2>&1; then
        cat "$dest/$mod.log" >&2
        exit 1
    fi
    echo "$mod passed"
done <groups
echo "Checked $(wc -l <manifest.tsv) additional files"
