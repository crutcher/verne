#!/usr/bin/env bash
# One proof for foldl, mapfoldl, and the reductions with `init`; and any(p, A) against count(p, A). Everything is written in a new
# folder under $WORK, or where mktemp puts it.
#
#     arrays/one-fold/run.sh [--warm] [--keep] [--mistakes]
#
# --warm uses AnTT's cache, --keep leaves the folder, --mistakes then makes four mistakes and has AnTT refuse each.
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
arrays=$PWD/arrays
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
cp src/{Save,Deep,Discover}.antt arrays/src/{Access,Bridge,Cuts,Fold,Local,Scan,Told,Vector}.antt arrays/{calls,one-fold}/*.antt \
  "$dir/openbase/src/"
sed 's/\.vals/\.slots/g;s/ vals =/ slots =/g' src/Save.antt > "$dir/openbase/src/Slots.antt"
cd "$dir/openbase"
# The proof for any(p, A), in the image of this folder.
for f in Orbit Callback; do sed 's/openbase\.Batch29/openbase.World/' "$arrays/src/$f.antt" > "src/$f.antt"; done
check() { nice -n 19 "$ANTT" check -j 2 --step-limit 400000000 --memory-limit 3GiB --process-memory 4GiB "$@"; }

nice -n 19 "${julia[@]}" "$arrays/one-fold/image.jl" > "$dir/image.log" 2>&1 || { tail "$dir/image.log"; exit 1; }
grep '^World:' "$dir/image.log"
nice -n 19 "${julia[@]}" "$arrays/one-fold/write.jl"
nice -n 19 "${julia[@]}" "$arrays/one-fold/trials.jl"
for f in src/*.antt; do [[ $f == src/Lib.antt ]] || printf 'pub mod %s\n' "$(basename "$f" .antt)"; done > src/Lib.antt
check "${mode[@]}" src > "$dir/check" 2>&1 || { grep -m 10 -E ':[0-9]+:' "$dir/check" | cut -c1-190; tail -3 "$dir/check"; exit 1; }
tail -1 "$dir/check"
echo "Folds with a proof: $(grep -c '^pub .* : .*Result ' src/Instances.antt)"
if [[ $mistakes == no ]]; then exit; fi

source "$arrays/calls/mistake.sh"
mistake 'a fold starts with the second word' Kernel 'fold a k 2 (start_one (raw (a 0)))' 'fold a k 2 (start_one (raw (a 1)))' Kernel correct
mistake 'u - x is x - u' Laws 'minus u x = raw (u + (18446744073709551616 - x))' 'minus u x = raw (x + (18446744073709551616 - u))' Laws minus_ok
mistake 'x -> x < 0 || isone(x) takes 28 moves for every word' Short 'cost x = cond (negative x) 8 28' 'cost x = 28' Short timing
mistake 'any(p, A) needs two words that pass' Transfer 'returns s (bool (ltb 0 m))' 'returns s (bool (ltb 1 m))' Transfer equivalent
