#!/usr/bin/env bash
# Use the revision with the original draw's evaluator and images. Keep all
# derived code, terms, examples and build products in the scratch workspace.
set -euo pipefail
: "${EVAL_WORK:?Set EVAL_WORK to a scratch directory}"
mkdir -p "$EVAL_WORK"
export EVAL_WORK
EVAL_WORK=$(mktemp -d "$(realpath "$EVAL_WORK")/wide.XXXXXX")
echo "Scratch $EVAL_WORK"
cd "$(dirname "$0")"
here=$PWD
d=docs/frontier/rfc02
pkg=$d/melt-rattle
repo=$EVAL_WORK/repo
tree=cf148c7f598e0d1be55e5b7473835673c63d2b7a
main=$(git rev-parse --path-format=absolute --git-common-dir)
gitdir=$(git rev-parse --absolute-git-dir)
export RATTLE=${RATTLE:-$(realpath "$main/../../rattle")}
export ANTT=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
export JOBS=1
unset IMAGES STARTS TERM_DIR OWN WATCHED TOP PATHS BLOCK_LIMIT SYMBOL_SLOT NATURAL VERDICT
mkdir "$repo"
git -C "$(git rev-parse --show-toplevel)" archive "$tree" | tar -x -C "$repo"
cp -r ../{melt,melt-proof,melt-proved,melt-rattle} "$repo/$d/"
cd "$repo"
GIT_DIR=$gitdir "$d/definition/check.sh" --version
# The scratch workspace is private to this run.
trap 'cd "$repo" && bazel shutdown' EXIT
build=(bazel build --jobs=2 --override_module=rattle="$RATTLE/rattle")
"${build[@]}" "//$d/melt-proof/checker/bench"
project=$(bun "$d/one-evaluator/generate.ts")
export TERM_DIR=$project/work
cd "$pkg"
bun draw.ts all
bun draw.ts baseline > "$EVAL_WORK/before.tsv"
cmp before.tsv "$EVAL_WORK/before.tsv"
bun methods.ts
bun harness.ts
bun changes.ts
cd "$repo"
methods=()
for dir in "$pkg"/blind[0-9]* "$pkg"/controls[0-9]*; do methods+=("//$dir"); done
"${build[@]}" --profile="$EVAL_WORK/build.gz" "${methods[@]}" "//$pkg/exercise" "//$pkg/unchanged"
bun "$pkg/results.ts" "$repo/bazel-bin/$pkg/exercise/exercise" > "$EVAL_WORK/table.md"
cmp "$here/TABLES.md" "$EVAL_WORK/table.md"
log=$EVAL_WORK/disputed.log
if "${build[@]}" "//$pkg/disputed" > "$log" 2>&1; then
    echo "Unexpected success for changed instruction claims" >&2
    exit 1
else
    status=$?
    if [[ $status != 1 ]]; then tail -20 "$log" >&2; exit "$status"; fi
fi
bun "$pkg/changes.ts" "$log"
grep 'Total' "$EVAL_WORK/table.md"
echo "All graphs linked and all comparisons matched."
