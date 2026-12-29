#!/usr/bin/env bash
# Tests of tools/shell/caller_root.sh (#3527), through layer_check.sh: run by an absolute path from
# another checkout, the script checks the checkout the caller stands in, and says so in its first line;
# outside a git checkout, or in one that isn't Verne's, it refuses with exit 2. The presubmit's static
# checks run it.
#
#   tools/shell/caller_root_test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
fails=0
check() {  # NAME, then the condition's command
  local name=$1; shift
  if "$@"; then echo "ok: $name"; else echo "FAIL: $name"; fails=$((fails + 1)); fi
}

# Two Verne-shaped checkouts: A holds the scripts, B holds a stand-in layer_check.ts that prints
# where it ran. A third repository has no Verne markers.
for c in a b; do
  mkdir -p "$WORK/$c/tools/shell" "$WORK/$c/tools/typescript/src" "$WORK/$c/sub"
  echo 1.14.0 > "$WORK/$c/tools/reference_julia"
  touch "$WORK/$c/MODULE.bazel"
  git -C "$WORK/$c" init -q
done
cp "$ROOT/tools/shell/layer_check.sh" "$ROOT/tools/shell/caller_root.sh" "$WORK/a/tools/shell/"
echo 'console.log(`ran in ${process.cwd()} with ${process.argv.slice(2).join(" ")}`);' > "$WORK/b/tools/typescript/src/layer_check.ts"
mkdir -p "$WORK/other" "$WORK/plain"
git -C "$WORK/other" init -q
a=$(cd "$WORK/a" && pwd -P) b=$(cd "$WORK/b" && pwd -P)

out=$(cd "$WORK/b/sub" && "$a/tools/shell/layer_check.sh" --plan)
check "the first line names the caller's checkout" [ "$(head -1 <<< "$out")" = "layer_check.sh: checking $b" ]
check "the work runs in the caller's checkout" [ "$(sed -n 2p <<< "$out")" = "ran in $b with --plan" ]

for d in other plain; do
  status=0
  # The ceiling keeps git from finding a checkout above $WORK, should $TMPDIR sit in one.
  err=$(cd "$WORK/$d" && GIT_CEILING_DIRECTORIES=$WORK "$a/tools/shell/layer_check.sh" --plan 2>&1 > /dev/null) || status=$?
  check "$d: refused with exit 2" [ "$status" = 2 ]
  check "$d: the refusal names the directory" grep -q "is not in a Verne checkout" <<< "$err"
done

[ "$fails" = 0 ] || { echo "$fails failed"; exit 1; }
echo "all pass"
