#!/usr/bin/env bash
# Calls of Base that give back a new Vector{Int64}: reverse, collect, copy, map, A .+ k and diff, for every length and all words.
# Everything is written in a new folder under $WORK, or where mktemp puts it.
#
#     new-arrays/run.sh [--warm] [--keep] [--mistakes]
#
# --warm uses AnTT's cache, --keep leaves the folder, --mistakes then makes six mistakes and has AnTT refuse each.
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
source "$(dirname "$0")/../prepare.sh"
export ARRAYS=$PWD/arrays OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
here=$PWD/new-arrays inputs=$PWD/../unknown-inputs/src
cp src/{Save,Deep,Discover}.antt arrays/src/{Access,Bridge,Commit,Cuts,Fold,Local,Paint,Told,Trace,Vector,Watch}.antt \
  arrays/calls/{Single,Reach}.antt new-arrays/*.antt new-arrays/{copy,diff}/*.antt "$dir/openbase/src/"
sed 's/\.vals/\.slots/g;s/ vals =/ slots =/g' src/Save.antt > "$dir/openbase/src/Slots.antt"
cd "$dir/openbase"
# The proof about memmove from unknown-inputs, in this project. Its `i` is the `int` of Rows; with that it needs no second image.
grep -q '^i = bits K.Int64$' "$inputs/Common.antt"
grep -q '^int n = bits K.Int64 n$' "$DEFINITION/src/Rows.antt"
sed 's/from unknown.Common use i$/from julia.Rows use int as i/' "$inputs/Memories.antt" > src/Memories.antt
sed 's/from unknown.Memories/from openbase.Memories/' "$inputs/CopyCells.antt" > src/CopyCells.antt
limits=(-j 6 --step-limit 400000000 --memory-limit 3GiB --process-memory 13GiB)
check() { nice -n 19 "$ANTT" check "${limits[@]}" "$@"; }
normal() { nice -n 19 "$ANTT" nf "${limits[@]}" "$@" 2>> "$dir/normal.log"; }
library() { for f in src/*.antt; do [[ $f == src/Lib.antt ]] || printf 'pub mod %s\n' "$(basename "$f" .antt)"; done > src/Lib.antt; }

nice -n 19 "${julia[@]}" "$here/image.jl" > "$dir/image.log" 2>&1 || { tail "$dir/image.log"; exit 1; }
grep '^World:' "$dir/image.log"
nice -n 19 "${julia[@]}" "$here/trials.jl"
# The functions that the proof about map names, and the type of its iterator, by their numbers in this image.
{
  printf -- '-- Written by run.sh from World.antt.\nfrom Prim.Native.Nat use ℕ\nfrom julia.State use Val, struct, named, empty\n'
  while read -r name julia; do
    number=$(grep -oP -- "-- \K[0-9]+(?= typeof\(\Q$julia\E\)\$)" src/World.antt)
    printf '\nabbrev pub %s : Val\n%s = struct (named %s empty) empty\n' "$name" "$name" "$number"
  done <<< $'collectTo collect_to!\nfirst collect_to_with_first!\nproperty getproperty\niterate iterate'
  printf '\nabbrev pub wrapper : ℕ\nwrapper = %s\n' "$(grep -oP '^Generator′ = \K\d+' src/World.antt)"
} > src/Callees.antt
source "$here/routes.sh"
library
check "${mode[@]}" src > "$dir/check" 2>&1 || { grep -m 10 -E ':[0-9]+:' "$dir/check" | cut -c1-190; tail -3 "$dir/check"; exit 1; }
tail -1 "$dir/check"
if [[ $mistakes == no ]]; then exit; fi

source "$ARRAYS/calls/mistake.sh"
mistake 'reverse(A) starts one place too early' Reverse 'out i = a (n - suc i)' 'out i = a (n - i)' Reverse 'visit|reverse'
mistake 'collect(A) leaves nothing behind' Observe 'b = 3; returns' 'b = 0; returns' Observe collect
mistake 'diff(A) subtracts the other way round' DiffHeap \
  'out a i = raw (a (suc i)) + (18446744073709551616 - raw (a i))' 'out a i = raw (a i) + (18446744073709551616 - raw (a (suc i)))' DiffHeap 'small2'
mistake 'x + k is x + k + 1' Shift 'plus k x = x + raw k' 'plus k x = x + raw k + 1' Shift law
mistake 'every length with 8n < 2^63 has room' Fill 'room n = ltb (n * 9) 9223372036854775808' 'room n = ltb (n * 8) 9223372036854775808' Reverse allocatedRev
mistake 'copy(A) takes 1,402 moves' Bulk 'final 1403 input' 'final 1402 input' Bulk budget
