#!/usr/bin/env bash
# Rebuild the old example separately. It has no role in the verdict.
# Use the same plain step that went into the watched term.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
work=${EVAL_WORK:?Use the scratch folder printed by run.sh}
export TERM_DIR
TERM_DIR=$(dirname "$(cat "$work/path")")
unset STARTS
mkdir -p "$work/melt-sink" "$work/plain-rattle"
# Tree of docs/frontier/rfc02/melt-sink on rfc02/trunk at the comparison.
git archive c859ac7ac1060f496110e8947805b6f3c2951523 | tar -x -C "$work/melt-sink"
cp -R docs/frontier/rfc02/plain-rattle/src "$work/plain-rattle/"
cd "$work/melt-sink"
timeout 540 bun print.ts > "$work/fast.txt"
timeout 540 bash build.sh calls
objdump -d -M intel --no-show-raw-insn --disassemble=main::fast "$work/calls" > "$work/fast.asm"
