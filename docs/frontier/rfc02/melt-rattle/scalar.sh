#!/usr/bin/env bash
# Run with nice -n 19. All standalone projects go in a fresh scratch folder.
set -euo pipefail
: "${EVAL_WORK:?Set EVAL_WORK to a scratch directory}"
mkdir -p "$EVAL_WORK"
EVAL_WORK=$(mktemp -d "$(realpath "$EVAL_WORK")/kernels.XXXXXX")
export EVAL_WORK
echo "Scratch $EVAL_WORK"
cd "$(dirname "$0")"
pkg=docs/frontier/rfc02/melt-rattle
root=$(git rev-parse --show-toplevel)
main=$(git rev-parse --path-format=absolute --git-common-dir)
export RATTLE=${RATTLE:-$(realpath "$main/../../rattle")}
export ANTT=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
export JOBS=1
export MELT_MEMORY=8GiB
unset STARTS TERM_DIR OWN WATCHED TOP PATHS BLOCK_LIMIT SYMBOL_SLOT NATURAL VERDICT
# ../melt wants TERM_DIR to be set. prepare.ts puts the real one in.
export TERM_DIR=$EVAL_WORK
bun prepare.ts
checker=docs/frontier/rfc02/melt-proof/checker/bench
bazel build --jobs=1 "//$checker"
bun verify.ts "$root/bazel-bin/$checker/bench" "$@"
bazel build --jobs=1 --profile="$EVAL_WORK/build.gz" "//$pkg/calls"
exe="$root/bazel-bin/$pkg/calls/calls"
bun examples.ts "$EVAL_WORK" "$exe"
objdump -d -M intel --no-show-raw-insn "$exe" > "$EVAL_WORK/kernels.asm"
if [[ -n ${KIT:-} ]]; then bash compare.sh; fi
cat /proc/loadavg
