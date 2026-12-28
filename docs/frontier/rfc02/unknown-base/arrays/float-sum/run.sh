#!/usr/bin/env bash
# How far sum(A) of a Vector{Float64} can be from the exact sum, in every order that a block allows. Everything is written in a new
# folder under $WORK, or where mktemp puts it.
#
#     arrays/float-sum/run.sh [--warm] [--keep] [--mistakes] [--native]
#
# --warm uses AnTT's cache, --keep leaves the folder, --mistakes then makes five mistakes and has AnTT refuse each. --native then
# measures what the compiler does on this machine; nothing of that is proved.
set -euo pipefail
keep=no mistakes=no native=no mode=(--no-cache)
for option do
  case "$option" in
    --warm) mode=() ;;
    --keep) keep=yes ;;
    --mistakes) mistakes=yes ;;
    --native) native=yes ;;
    *) echo "usage: $0 [--warm] [--keep] [--mistakes] [--native]" >&2; exit 2 ;;
  esac
done
command -v bun > /dev/null || { echo "bun has to be on the PATH" >&2; exit 2; }
source "$(dirname "$0")/../../prepare.sh"
arrays=$PWD/arrays
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
logic=$RATTLE/rattle/logic
mounts=$(printf '"%s":"%s",' julia "$DEFINITION" reals "$RATTLE/antt/lib/reals" RattleFloats "$logic/floats" RattleSep "$logic/sep")
project openbase "$dir/openbase" "$mounts"
cp src/{Save,Deep,Discover}.antt arrays/src/{Access,Bridge,Cuts,Fold,Local,Told,Vector}.antt arrays/calls/{Single,Reach,Traverse}.antt \
  arrays/blocks/{Leaf,Interval,Pair,Quick,Route,Tree,Whole}.antt arrays/float-sum/*.antt arrays/switch/Split.antt "$dir/openbase/src/"
sed 's/\.vals/\.slots/g;s/ vals =/ slots =/g' src/Save.antt > "$dir/openbase/src/Slots.antt"
cd "$dir/openbase"
check() { nice -n 19 "$ANTT" check -j 2 --step-limit 400000000 --memory-limit 3GiB --process-memory 4GiB "$@"; }

for image in blocks float-sum; do
  nice -n 19 "${julia[@]}" "$arrays/$image/image.jl" > "$dir/image.log" 2>&1 || { tail "$dir/image.log"; exit 1; }
  grep -E '^D?World:' "$dir/image.log"
done
bun "$arrays/float-sum/specialize.ts" src
nice -n 19 "${julia[@]}" "$arrays/float-sum/trials.jl"
for f in src/*.antt; do [[ $f == src/Lib.antt ]] || printf 'pub mod %s\n' "$(basename "$f" .antt)"; done > src/Lib.antt
check "${mode[@]}" src > "$dir/check" 2>&1 || { grep -m 10 -E ':[0-9]+:' "$dir/check" | cut -c1-190; tail -3 "$dir/check"; exit 1; }
tail -1 "$dir/check"
if [[ $mistakes == yes ]]; then
  source "$arrays/calls/mistake.sh"
  mistake 'a full block needs 1,022 additions one after the other, not 1,023' Shape '  Shallow t (1023 + d)' '  Shallow t (1022 + d)' Shape depth
  mistake 'the bound has 2^54 in place of 2^53' Account \
    'rate = 1 // 9007199254739916' 'rate = 1 // 18014398509480908' Account combine
  mistake 'a tree takes the third number twice and leaves out the fourth' Choice \
    '(chain 4 61)) (at 3), block' '(chain 4 61)) (at 2), block' Choice second
  mistake 'the two allowed answers are equal' Choice 'different : 0 ≡ bits_of_one → ⊥' 'different : 0 ≡ bits_of_one' Choice different
  mistake 'a block has up to 1,025 numbers' Shape \
    '((j ≤ i + 1024) × Cover i j (fork l r))' '((j ≤ i + 1025) × Cover i j (fork l r))' Shape 'block|depth'
fi
if [[ $native == yes ]]; then
  for cpu in x86-64 native; do
    for level in 0 1 2; do
      printf '\n-O%s -C %s\n' "$level" "$cpu"
      nice -n 19 "$JULIA" "-O$level" --startup-file=no --threads=1 -C "$cpu" "$arrays/float-sum/native/probe.jl"
    done
  done
fi
