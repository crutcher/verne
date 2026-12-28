#!/usr/bin/env bash
# Two draws of loops that the scripts had never seen, by the rule of DRAW.md. The first is for folds/, as it was. For the second, scan.jl
# and scan.ts had been added, after a look at the first. Everything is written in a new folder under $WORK, or where mktemp puts it.
#
#     arrays/frozen-loops/run.sh [--keep] [--saved]
#
# --saved takes the two tables that are kept here, and doesn't make the draws again.
set -euo pipefail
keep=no draw=yes
for option do
  case "$option" in
    --keep) keep=yes ;;
    --saved) draw=no ;;
    *) echo "usage: $0 [--keep] [--saved]" >&2; exit 2 ;;
  esac
done
command -v bun > /dev/null || { echo "bun has to be on the PATH" >&2; exit 2; }
source "$(dirname "$0")/../../prepare.sh"
arrays=$PWD/arrays here=$PWD/arrays/frozen-loops src=$dir/openbase/src
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
julia=(nice -n 19 "${julia[@]}")
cp src/{Save,Deep,Discover}.antt arrays/src/{Access,Bridge,Cuts,Fold,Local,Told,Trace,Vector,Watch}.antt "$src/"
sed 's/\.vals/\.slots/g;s/ vals =/ slots =/g' src/Save.antt > "$src/Slots.antt"

if [[ $draw == yes ]]; then
  "${julia[@]}" "$here/draw.jl" 20261232 "$arrays/folds/draw.tsv" > "$dir/first.tsv" & first=$!
  "${julia[@]}" "$here/draw.jl" 20261233 "$arrays/folds/draw.tsv" "$here/first.tsv" > "$dir/second.tsv"
  wait "$first"
  for lot in first second; do cmp "$here/$lot.tsv" "$dir/$lot.tsv"; done
fi

library() { for f in src/*.antt; do [[ $f == src/Lib.antt ]] || printf 'pub mod %s\n' "$(basename "$f" .antt)"; done > src/Lib.antt; }
check() { nice -n 19 "$ANTT" check -j 2 --step-limit 400000000 --memory-limit 3GiB --process-memory 4GiB "$@"; }
normal() { nice -n 19 "$ANTT" nf -j 2 --step-limit 230000000 --memory-limit 3GiB --process-memory 4GiB "$@" 2>> nf.log; }

# With folds/, each call apart, so that one that fails doesn't stop the others. findmin comes along there, and doesn't count.
folds() {
  "${julia[@]}" "$arrays/folds/synth.jl" "$1" > synth.log 2>&1 || { tail synth.log; return 1; }
  awk -F'\t' -v lot="$2" 'NR == FNR { name[$1] = $2; next }
    sub(/^Skip /, "") && sub(/ unmodelled slot$/, "") { list = list " " name[$0] }
    END { print lot " draw, what they keep from turn to turn is not in the grammar of folds/:" list }' "$1" synth.log
  bun "$arrays/folds/probe.ts"
  library
  mv meta all
  while IFS=$'\t' read -r i _ _ _ _ kind _ _ out _; do
    grep -q "^$i"$'\t' "$1" || continue
    normal src/FoldProbes.antt "profile$i" > "p$i" || continue
    normal src/FoldProbes.antt "profile${i}e" > "p${i}e" || continue
    if [[ $kind == indexed || $out == exists || $out == every ]]; then normal src/FoldProbes.antt "profile${i}b" > "p${i}b" || continue; fi
    awk -F'\t' -v i="$i" '$1 == i' all > meta
    bun "$arrays/folds/generate.ts" > "generate$i.log" 2>&1 || echo "$i: no proof written"
  done < all
}
scans() {
  "${julia[@]}" "$here/scan.jl" "$1" > scan.log 2>&1 || { tail scan.log; return 1; }
  if [[ ! -s scans ]]; then return; fi
  bun "$here/scan.ts" probe
  library
  while read -r i _; do for run in "$i" "${i}y" "${i}e"; do normal src/Calls.antt "t$run" > "t$run"; done; done < scans
  bun "$here/scan.ts" write
}
# lot NAME: a project of its own. A call counts if AnTT accepts its proof, and all the comparisons with Julia.
lot() {
  local table=$here/$1.tsv old=() new=()
  mkdir "$dir/$1"
  cp -R "$dir/openbase" "$dir/$1/"
  cd "$dir/$1/openbase"
  folds "$table" "$1"
  for f in src/Fold[0-9]*.antt; do if [[ -e $f ]]; then echo "$(basename "$f" .antt)"; fi; done > by-folds
  scans "$table"
  "${julia[@]}" "$here/trials.jl" "$table"
  library
  while IFS=$'\t' read -r i name _; do
    if [[ $i == '#'* || ! -e src/Fold$i.antt ]]; then continue; fi
    if check "src/FoldTrials$i.antt" > "check$i" 2>&1 && grep -q '^pub correct :' "src/Fold$i.antt"; then
      if grep -qx "Fold$i" by-folds; then old+=("$name"); else new+=("$name"); fi
    else
      echo "$1 $i $name: refused"
      rm "src/Fold$i.antt" "src/FoldTrials$i.antt"
    fi
  done < "$table"
  library
  check --no-cache src > check 2>&1 || { tail check; exit 1; }
  tail -1 check
  echo "$1 draw, of $(grep -vc '^#' "$table"): ${#old[@]} proved by folds/ (${old[*]-}), ${#new[@]} by scan.ts (${new[*]-})"
}
lot first
lot second
