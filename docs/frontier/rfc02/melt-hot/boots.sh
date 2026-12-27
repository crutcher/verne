#!/usr/bin/env bash
# Normalize the initial state independently of the evaluator history.
set -euo pipefail
w=${EVAL_WORK:?}
export IMG_ROOT=$w/build/docs/frontier/rfc02/one-evaluator
export PROJECT=$(cat "$w/project")
group=$1
export IMAGES="$w/$group/project/src"
mkdir -p "$w/boots"
awk -v group="$group" '$1 == group {print $2}' "$(dirname "$0")/draw.tsv" |
  xargs -n 1 -P 4 bash -c '
    id=$1
    bun "$IMG_ROOT/image.ts" "$id" --project "$PROJECT" > "$EVAL_WORK/boots/$id" 2> "$EVAL_WORK/boots/$id.log" ||
      { echo "$id failed" >&2; exit 1; }
  ' boot
