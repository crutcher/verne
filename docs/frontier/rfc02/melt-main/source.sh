#!/usr/bin/env bash
# Keep the commit fixed for a repeatable proof. The budget lemma isn't on main.
set -euo pipefail
cd "$(dirname "$0")/../../../.."
: "${SOURCE:?Set SOURCE to an empty scratch directory}"
mkdir -p "$SOURCE"
main=${1:-df4811234e33e29e3896541c6fc7e69ad338e907}
git archive "$main" crates tests/driver | tar -x -C "$SOURCE"
mkdir -p "$SOURCE/crates/verne/eval/lemmas/Machine"
cp docs/frontier/rfc02/melt-main/budget/*.antt "$SOURCE/crates/verne/eval/lemmas/Machine/"
echo "Sources $main and the budget lemma in $SOURCE"
