#!/usr/bin/env bash
# The test on functions that the scripts had never seen: draw 20 new ones, look at each on known vectors, and let the scripts try
# those that they could reach, each in an image of its own. DRAW.md has the rule. Everything is written in a new folder under
# $WORK, or where mktemp puts it.
#
#     arrays/frozen/run.sh [--keep]
set -euo pipefail
keep=no
for option do
  case "$option" in
    --keep) keep=yes ;;
    *) echo "usage: $0 [--keep]" >&2; exit 2 ;;
  esac
done
command -v bun > /dev/null || { echo "bun has to be on the PATH" >&2; exit 2; }
source "$(dirname "$0")/../../prepare.sh"
arrays=$PWD/arrays lots=$(realpath ../unknown-inputs) src=$dir/openbase/src
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
julia=(nice -n 19 "${julia[@]}")
cp src/{Save,Deep,Discover}.antt arrays/src/{Trace,Cuts,Access,Vector,Local}.antt "$src/"
sed 's/\.vals/\.slots/g;s/ vals =/ slots =/g' src/Save.antt > "$src/Slots.antt"

# No name of the three older draws is in the hat. The draw has to be the one that was committed.
awk '/^[0-9]/ {print $1 "\t" $2}' draw/draw.txt > "$dir/small"
"${julia[@]}" "$arrays/draw.jl" 20261230 "$lots"/{blind-20,next-method}/lot.txt "$dir/small" "$arrays/draw.tsv" > "$dir/draw.tsv"
cmp "$arrays/frozen/draw.tsv" "$dir/draw.tsv"
"${julia[@]}" "$arrays/survey.jl" "$dir/draw.tsv" > "$dir/survey"

# One function, as number 1 of a project of its own.
try() (
  set -e
  mkdir "$dir/$1"
  cp -R "$dir/openbase" "$dir/$1/"
  cd "$dir/$1/openbase"
  awk -F'\t' -v n="$1" 'BEGIN {OFS = "\t"} $1 == n {$1 = 1; print}' "$dir/draw.tsv" > one
  "${julia[@]}" "$arrays/images.jl" src one 1
  bun "$arrays/seek.ts" one probe 1
  library() { for f in src/*.antt; do [[ $f == src/Lib.antt ]] || printf 'pub mod %s\n' "$(basename "$f" .antt)"; done > src/Lib.antt; }
  normal() { nice -n 19 "$ANTT" nf -j 2 --step-limit 90000000 --memory-limit 2GiB --process-memory 3GiB "$@"; }
  library
  normal src/Probes.antt profile1 > pr1
  if ! grep -q address pr1; then normal src/Probes.antt straight1 > st1; fi
  bun "$arrays/seek.ts" one build 1
  library
  grep -q '^  pub correct :' src/Case1.antt
  nice -n 19 "$ANTT" check -j 2 --step-limit 400000000 --memory-limit 3GiB --process-memory 4GiB --no-cache src
)
proved=0
while read -r id name _ look _; do
  if [[ $look == export || $look == backedge || $look == allocation || $look == multiple ]]; then
    echo "$id $name: not tried, $look"
    continue
  fi
  # Not `if try`: that would switch off -e inside.
  set +e; try "$id" < /dev/null > "$dir/$id.log" 2>&1; status=$?; set -e
  if [[ $status == 0 ]]; then
    proved=$((proved + 1))
    echo "$id $name: proved. $(tail -1 "$dir/$id.log")"
  else
    echo "$id $name: failed. $(grep -m 1 -oE 'throw Error.*|TypeMismatch: in[^:]*|normal form is over 1 MiB long' "$dir/$id.log")"
  fi
done < <(grep -v '^#' "$dir/survey")
echo "$proved of 20 proved"
