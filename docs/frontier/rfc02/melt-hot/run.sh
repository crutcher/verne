#!/usr/bin/env bash
# Build the pinned model, capture the programs and reproduce the tables.
set -euo pipefail
ulimit -c 0
cd "$(dirname "$0")/../../../.."
p=docs/frontier/rfc02
h=$p/melt-hot
export RATTLE=${RATTLE:-$(realpath "$(git rev-parse --path-format=absolute --git-common-dir)/../../rattle")}
export ANTT=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
export JULIA=${JULIA:-$HOME/.local/opt/julia-1.14.0-rc1/bin/julia}
export JOBS=1
unset METHODS EVAL_BIN STARTS IMAGES RESUME
w=${EVAL_WORK:?Set EVAL_WORK to a scratch folder}
mkdir -p "$w"
export EVAL_WORK=$(mktemp -d "$(realpath "$w")/study.XXXXXX")
w=$EVAL_WORK
d=$w/build/$p
export TERM_DIR="$w/term" TMPDIR="$w"
echo "Work in $w"
"$h/stage.sh"
(cd "$w/build" && bazel --batch build --jobs=2 --override_module=rattle="$RATTLE/rattle" \
    "//$p/melt-proof/checker/bench" "//$p/evaluator:evaluator_unproved")
bun "$d/one-evaluator/generate.ts" > "$w/project"
ln -s "$(tail -1 "$w/project")/work" "$w/term"
METHODS=Programs:s:1 bun "$d/melt/prepare.ts" > "$w/starts"
METHODS=Programs:s:1 STARTS="$(cat "$w/starts")" bun "$d/melt-hot/control.ts"
for group in profile test; do
  bun "$h/inputs.ts" "$group"
  REFERENCE="$JULIA" JULIA="$PWD/$h/julia" NPROC=5 JUDGE_ANYWAY=1 \
    python3 -B "$d/yardstick/yardstick.py" export "$w/$group"
  "$h/boots.sh" "$group"
  WORKERS=4 bun "$h/batch.ts" record "$group"
  WORKERS=4 bun "$h/batch.ts" profile "$group"
  if [ "$group" = profile ]; then
    bun "$d/melt-hot/bridge.ts" C006 "$w/boots/C006" 8192
    bun "$h/rank.ts"
    cmp "$w/ranking.json" "$h/results/ranking.json"
  fi
  for phase in before after; do
    WORKERS=${WORKERS:-4} bun "$h/batch.ts" score "$group" "$phase"
  done
done
bun "$h/tables.ts"
echo "Tables in $w/tables and profiles in $w/{profile,test}"
