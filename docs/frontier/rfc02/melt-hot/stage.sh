#!/usr/bin/env bash
# Run from the repository root. Only the scratch tree receives old sources.
set -euo pipefail
p=docs/frontier/rfc02
w=${EVAL_WORK:?Set EVAL_WORK to a fresh absolute path}
b=$w/build
d=$b/$p
pin=cf148c7f598e0d1be55e5b7473835673c63d2b7a
mkdir -p "$b"
git archive "$pin" "$p"/{one-evaluator,definition,stackless,unknown-inputs,yardstick,evaluator} \
  crates/math/nat crates/rattle/{facts,show} tools/bazel bazel MODULE.bazel .bazel{rc,version} BUILD.bazel | tar -x -C "$b"
cp -r "$p"/{reopen,melt,melt-proof,melt-proved,melt-hot} "$d/"
GIT_DIR=$(git rev-parse --absolute-git-dir) "$d/definition/check.sh" --version
python3 -B "$d/yardstick/yardstick.py" collect "$w/raw"
bun "$p/melt-hot/sample.ts" | cmp "$p/melt-hot/draw.tsv" -
