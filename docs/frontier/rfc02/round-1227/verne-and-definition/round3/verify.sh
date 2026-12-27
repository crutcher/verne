#!/usr/bin/env bash
# Repeat one or more bounded proof checks in the project check.sh generated.
set -euo pipefail
cd "$1"
shift
ANTT=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
flags=()
if [[ ${FRESH:-0} == 1 ]]; then flags+=(--no-cache); fi
if [[ $# == 0 ]]; then mapfile -t modules < check.list; set -- "${modules[@]}"; fi
for item in "$@"; do
    grep -Fxq "$item" check.list
    echo "Checking $item ${flags[*]}"
    if ! timeout -k 1 117s "$ANTT" check -j 1 --process-memory 4GiB "${flags[@]}" "src/$item.antt" >"$item.log" 2>&1; then
        head -c 1500 "$item.log"
        echo "Check of $item did not finish successfully"
        exit 1
    fi
    grep "src/$item.antt: .*admitted, 0 rejected, 0 with holes" "$item.log" | cut -d';' -f1
done
