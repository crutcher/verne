#!/usr/bin/env bash
# map(F, [x]) with a type F that gives back x itself. Everything is written in a new folder under $WORK, or where mktemp puts it.
#
#     new-arrays/constructor/run.sh [--warm] [--keep] [--mistakes]
#
# --warm uses AnTT's cache, --keep leaves the folder, --mistakes then makes two mistakes and has AnTT refuse each.
set -euo pipefail
keep=no mistakes=no mode=(--no-cache)
for option do
  case "$option" in
    --warm) mode=() ;;
    --keep) keep=yes ;;
    --mistakes) mistakes=yes ;;
    *) echo "usage: $0 [--warm] [--keep] [--mistakes]" >&2; exit 2 ;;
  esac
done
command -v bun > /dev/null || { echo "bun has to be on the PATH" >&2; exit 2; }
source "$(dirname "$0")/../../prepare.sh"
export ARRAYS=$PWD/arrays OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
here=$PWD/new-arrays/constructor
cp src/{Save,Deep,Discover}.antt arrays/src/{Access,Bridge,Cuts,Fold,Local,Vector}.antt arrays/calls/{Single,Reach}.antt \
  "$here/Constructor.antt" "$dir/openbase/src/"
sed 's/\.vals/\.slots/g;s/ vals =/ slots =/g' src/Save.antt > "$dir/openbase/src/Slots.antt"
cd "$dir/openbase"
check() { nice -n 19 "$ANTT" check -j 2 --step-limit 400000000 --memory-limit 3GiB --process-memory 4GiB "$@"; }

nice -n 19 "${julia[@]}" "$here/image.jl" > "$dir/image.log" 2>&1 || { tail "$dir/image.log"; exit 1; }
grep -E '^World:|^Julia' "$dir/image.log"
for f in src/*.antt; do [[ $f == src/Lib.antt ]] || printf 'pub mod %s\n' "$(basename "$f" .antt)"; done > src/Lib.antt
check "${mode[@]}" src > "$dir/check" 2>&1 || { grep -m 10 -E ':[0-9]+:' "$dir/check" | cut -c1-190; tail -3 "$dir/check"; exit 1; }
tail -1 "$dir/check"
if [[ $mistakes == no ]]; then exit; fi

source "$ARRAYS/calls/mistake.sh"
mistake 'the vector in the TypeError still holds 0' Constructor '[ some (word (a 0)) ]' '[ some (word 0) ]' Constructor singleton
mistake 'map(F, [x]) throws a BoundsError' Constructor 'struct K.TypeError args' 'struct K.BoundsError args' Constructor singleton
