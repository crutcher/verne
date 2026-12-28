#!/usr/bin/env bash
# sum(A), and three more reductions that Julia cuts into blocks, at every length. Everything is written in a new folder under $WORK,
# or where mktemp puts it.
#
#     arrays/blocks/run.sh [--warm] [--keep] [--mistakes]
#
# --warm uses AnTT's cache, --keep leaves the folder, --mistakes then makes five mistakes and has AnTT refuse each.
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
cp src/{Save,Deep,Discover}.antt arrays/src/{Access,Bridge,Cuts,Fold,Local,Told,Vector}.antt arrays/{calls,blocks}/*.antt \
  arrays/switch/Split.antt "$dir/openbase/src/"
sed 's/\.vals/\.slots/g;s/ vals =/ slots =/g' src/Save.antt > "$dir/openbase/src/Slots.antt"
cd "$dir/openbase"
check() { nice -n 19 "$ANTT" check -j 2 --step-limit 400000000 --memory-limit 3GiB --process-memory 4GiB "$@"; }

nice -n 19 "${julia[@]}" "$arrays/blocks/image.jl" > "$dir/image.log" 2>&1 || { tail "$dir/image.log"; exit 1; }
grep '^World:' "$dir/image.log"
nice -n 19 "${julia[@]}" "$arrays/blocks/trials.jl"
for f in src/*.antt; do [[ $f == src/Lib.antt ]] || printf 'pub mod %s\n' "$(basename "$f" .antt)"; done > src/Lib.antt
check "${mode[@]}" src > "$dir/check" 2>&1 || { grep -m 10 -E ':[0-9]+:' "$dir/check" | cut -c1-190; tail -3 "$dir/check"; exit 1; }
tail -1 "$dir/check"
grep -h '^pub .* : .*Result ' src/Reductions.antt
grep -A 1 '^pub sum :' src/Add.antt
if [[ $mistakes == no ]]; then exit; fi

source "$arrays/calls/mistake.sh"
mistake 'the vector is split one further than the middle' Interval 'mid i j = i + (j - i) / 2' 'mid i j = i + (j - i) / 2 + 1' Interval split
mistake 'a block has up to 1,025 words' Interval 'small i j = ltb (j - i) 1024' 'small i j = ltb (j - i) 1025' Interval choose
mistake 'the right half stands before the left one' Tree '(op (tree d i (mid i j)) (tree d (suc (mid i j)) j))' \
  '(op (tree d (suc (mid i j)) j) (tree d i (mid i j)))' Tree correct
mistake 'with - in place of +, blocks give what the fold from the left gives' Add 'use id, add' 'use id, diff as add' Add assoc
mistake 'mapreduce(identity, -, A) is -1,023 on 1,025 ones, as foldl(-, A) is' Trials \
  'told (R.some_subtract 1025 (λ _. 1)) ≡ value (int 18446744073709551615)' \
  'told (R.some_subtract 1025 (λ _. 1)) ≡ value (int 18446744073709550593)' Trials 'trial[0-9]+'
