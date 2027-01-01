#!/usr/bin/env bash
# Eight reductions of Base change the algorithm at length 16. Prove for each which way it goes, and for the four that add or multiply
# what they answer at all lengths from 0 to 15. Everything is written in a new folder under $WORK, or where mktemp puts it.
#
#     arrays/switch/run.sh [--warm] [--keep]
set -euo pipefail
keep=no mode=(--no-cache)
for option do
  case "$option" in
    --warm) mode=() ;;
    --keep) keep=yes ;;
    *) echo "usage: $0 [--warm] [--keep]" >&2; exit 2 ;;
  esac
done
command -v bun > /dev/null || { echo "bun has to be on the PATH" >&2; exit 2; }
source "$(dirname "$0")/../../prepare.sh"
arrays=$PWD/arrays
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
cp src/{Save,Deep,Discover}.antt arrays/src/{Access,Cuts,Fold,Local,Told,Trace,Vector,Watch}.antt arrays/switch/Split.antt "$dir/openbase/src/"
sed 's/\.vals/\.slots/g;s/ vals =/ slots =/g' src/Save.antt > "$dir/openbase/src/Slots.antt"
cd "$dir/openbase"
limits=(-j 2 --step-limit 400000000 --memory-limit 3GiB --process-memory 4GiB)
library() { for f in src/*.antt; do [[ $f == src/Lib.antt ]] || printf 'pub mod %s\n' "$(basename "$f" .antt)"; done > src/Lib.antt; }

nice -n 19 "${julia[@]}" "$arrays/switch/images.jl" "$arrays"/frozen-loops/{first,second}.tsv "$arrays/folds/draw.tsv" > "$dir/images.log" 2>&1 ||
  { tail "$dir/images.log"; exit 1; }
grep '^Reductions:' "$dir/images.log"
bun "$arrays/switch/write.ts" probe
library
while read -r i _; do
  nice -n 19 "$ANTT" nf "${limits[@]}" src/Route.antt "inputs$i" > "g$i" 2>> "$dir/nf.log"
  nice -n 19 "$ANTT" nf "${limits[@]}" src/Route.antt "made$i" > "made$i" 2>> "$dir/nf.log"
done < gates
bun "$arrays/switch/write.ts" write
nice -n 19 "${julia[@]}" "$arrays/switch/trials.jl"
library
nice -n 19 "$ANTT" check "${limits[@]}" "${mode[@]}" src > "$dir/check" 2>&1 || { tail "$dir/check"; exit 1; }
tail -1 "$dir/check"
while IFS=$'\t' read -r i name _ op _; do
  grep -q '^  pub correct :' "src/Gate$i.antt"
  if [[ $op == - ]]; then
    echo "$name: which way it goes"
  else
    grep -q '^pub correct :' "src/Short$i.antt"
    echo "$name: which way it goes, and the answer below length 16, with $op"
  fi
done < gates
