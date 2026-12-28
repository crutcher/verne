#!/usr/bin/env bash
# sum(a) > t for a Vector{Float64}, answered by machine code that adds in another order and still gives the definition's answer. Everything
# is written in a new folder under $WORK, or where mktemp puts it.
#
#     arrays/fast-comparison/run.sh [--warm] [--keep] [--mistakes] [--times] [--captured]
#
# --warm uses AnTT's cache, --keep leaves the folder, --mistakes then makes nine mistakes and has AnTT refuse each. --times measures.
# --captured takes the listings in captured/ as they are: for a processor that isn't the one they come from. Then nothing is read,
# tested or measured here.
set -euo pipefail
mistakes=no captured=no times='' mode=(--no-cache) keep=no
for option do
  case "$option" in
    --warm) mode=() ;;
    --keep) keep=yes ;;
    --mistakes) mistakes=yes ;;
    --times) times=times ;;
    --captured) captured=yes ;;
    *) echo "usage: $0 [--warm] [--keep] [--mistakes] [--times] [--captured]" >&2; exit 2 ;;
  esac
done
here=$(cd "$(dirname "$0")" && pwd)
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1

# The modules of ../native-sum and ../float-sum, with their own checks. It says where it leaves them.
flags=(--warm --keep)
[[ $captured == no ]] || flags+=(--captured)
below=$("$here/../native-sum/run.sh" "${flags[@]}") || { tail -n 5 <<< "$below"; exit 1; }
echo "$below"
dir=$(sed -n 's/^Kept in //p' <<< "$below")
[[ $keep == yes ]] || trap 'rm -rf -- "$dir"' EXIT
cd "$dir/openbase"
check() { nice -n 19 "$ANTT" check -j 2 --step-limit 400000000 --memory-limit 3GiB --process-memory 4GiB "$@"; }

# The definition's side: the image of f(a, t) = sum(a) > t.
DEFINITION=$dir/definition nice -n 19 "$JULIA" -O1 --startup-file=no --threads=1 -C x86-64 "$here/caller/image.jl" > "$dir/image.log" 2>&1 ||
  { tail "$dir/image.log"; exit 1; }
grep '^VWorld:' "$dir/image.log"
bun "$here/caller/prepare.ts" src

# The machine's side: read the code of this machine, compare it with captured/, and test it.
fresh=$here/captured
if [[ $captured == no ]]; then
  fresh=$dir/fresh
  for cpu in x86-64 native; do
    julia=(nice -n 19 "$JULIA" -O2 --startup-file=no --threads=1 -C "$cpu")
    printf '\n-O2 -C %s\n' "$cpu"
    "${julia[@]}" "$here/capture/probe.jl" "$cpu"
    "${julia[@]}" "$here/capture/bench.jl" "$cpu" "$fresh/$cpu" $times
  done
fi
for f in "$here"/{,meaning/,proof/}*.antt; do
  [[ ! -e src/$(basename "$f") ]] || { echo "$f has the name of another module" >&2; exit 1; }
  cp "$f" src/
done
bun "$here/capture/control.ts" "$fresh" src/Control.antt
bun "$here/capture/scan.ts" "$fresh" src/ScanImage.antt
for cpu in x86-64 native; do mkdir -p "$dir/ordered/$cpu"; cp "$here/captured/$cpu/ordered/"*.txt "$dir/ordered/$cpu/"; done
bun "$here/capture/direct.ts" "$dir/ordered" src/DirectImage.antt
for table in Control ScanImage DirectImage; do cmp "src/$table.antt" "$here/captured/$table.antt"; done
for f in src/*.antt; do [[ $f == src/Lib.antt ]] || printf 'pub mod %s\n' "$(basename "$f" .antt)"; done > src/Lib.antt
check "${mode[@]}" src > "$dir/check" 2>&1 || { grep -m 10 -E ':[0-9]+:' "$dir/check" | cut -c1-190; tail -3 "$dir/check"; exit 1; }
tail -1 "$dir/check"
if [[ $mistakes == yes ]]; then
  source "$here/../calls/mistake.sh"
  # also FILE OLD NEW: a change that belongs to the next mistake, everywhere in FILE. undo takes these back.
  also() {
    [[ -e $dir/also.$1 ]] || cp "src/$1.antt" "$dir/also.$1"
    grep -qF -- "$2" "src/$1.antt" || { echo "$1: nothing to change" >&2; exit 1; }
    OLD=$2 NEW=$3 bun -e 'const f = process.argv[1]; const s = await Bun.file(f).text(); await Bun.write(f, s.replaceAll(process.env.OLD, () => process.env.NEW))' "src/$1.antt"
  }
  undo() { for f in "$dir"/also.*; do mv "$f" "src/${f##*/also.}.antt"; done; }

  also Radius 4494592428115755008 4490088828488384512
  also Radius 13717964464970530816 13713460865343160320
  mistake 'the smallest radius is 2^-26, not 2^-25' Radius '1 // 33554432' '1 // 67108864' Radius tiny
  undo
  also Range 4598175219545276416 4593671619917905920
  mistake 'the scan lets numbers up to 32 through, not 16' ScanIntel 'bias = 4598175219545276416' 'bias = 4593671619917905920' Range each
  undo
  mistake 'the scan stops one number early' ScanIntel 'x4839f0 a n s = cmp s s.ax s.si' 'x4839f0 a n s = cmp s (s.ax - 1) s.si' ScanLoops scalarB
  mistake 'x - t is computed as t - x' Judge 'x = gap s.x s.y' 'x = gap s.y s.x' Branch exact
  mistake 'the fast way says "greater" at the edge of the radius, too' Judge \
    'x660f2ec1 k s = k (record s { flag = less s.y s.x })' 'x660f2ec1 k s = k (record s { flag = not (less s.x s.y) })' Branch exact
  mistake 'a vector with up to 2^33 numbers takes the fast way' Dispatch 'ax = 4294967296' 'ax = 8589934592' Substitute whole
  mistake 'the second question goes to the fast sum again' Control 'gateB117 = G.x48b8_fallback' 'gateB117 = G.x48b8_sum' Substitute whole
  also Dispatch 'use Bool, false, true, cond' 'use Bool, false, true, cond, not'
  mistake 'the second question is answered with >=, not >' Dispatch 'flag = less s.spill s.x' 'flag = not (less s.x s.spill)' Substitute whole
  undo
  mistake "the definition's comparison has its sides the other way round" Observe 'bool (less (raw t) x)' 'bool (less x (raw t))' Observe routes
fi
