#!/usr/bin/env bash
# Scripts that learn what a loop of Base keeps from turn to turn, and write its proof: on 27 loop bodies that they were developed on, on
# 3 that share a call with a held-out one, and on 31 that were held out, by the rule of DRAW.md. Everything is written in a new folder
# under $WORK, or where mktemp puts it.
#
#     learned-loops/run.sh [--warm] [--keep] [--saved]
#
# --warm uses AnTT's cache, --keep leaves the folder, --saved takes the three tables that are kept here, and doesn't make the draw again.
set -euo pipefail
keep=no draw=yes mode=(--no-cache)
for option do
  case "$option" in
    --warm) mode=() ;;
    --keep) keep=yes ;;
    --saved) draw=no ;;
    *) echo "usage: $0 [--warm] [--keep] [--saved]" >&2; exit 2 ;;
  esac
done
command -v bun > /dev/null || { echo "bun has to be on the PATH" >&2; exit 2; }
source "$(dirname "$0")/../prepare.sh"
export ARRAYS=$PWD/arrays OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
here=$PWD/learned-loops src=$dir/openbase/src
julia=(nice -n 19 "${julia[@]}")
cp src/{Save,Deep,Discover}.antt arrays/src/{Access,Bridge,Cuts,Fold,Local,Told,Vector,Watch}.antt arrays/calls/Reach.antt "$src/"
sed 's/\.vals/\.slots/g;s/ vals =/ slots =/g' src/Save.antt > "$src/Slots.antt"

if [[ $draw == yes ]]; then
  mkdir "$dir/draw"
  cd "$dir/draw"
  for first in 1 5 9; do
    pids=()
    for ((part = first; part < first + 4; part++)); do "${julia[@]}" "$here/draw.jl" 12 "$part" > "log$part" 2>&1 & pids+=("$!"); done
    for pid in "${pids[@]}"; do wait "$pid" || { tail -n 3 log*; exit 1; }; done
  done
  "${julia[@]}" "$here/draw.jl" 12
  for lot in train shared held-out; do cmp "$here/$lot.tsv" "$lot.tsv"; done
fi

limits=(-j 2 --step-limit 400000000 --memory-limit 3GiB --process-memory 4GiB)
library() { for f in src/*.antt; do [[ $f == src/Lib.antt ]] || printf 'pub mod %s\n' "$(basename "$f" .antt)"; done > src/Lib.antt; }
check() { nice -n 19 "$ANTT" check "${limits[@]}" "$@"; }
normal() { nice -n 19 "$ANTT" nf "${limits[@]}" "$@" 2>> normal.log; }
compared() { [[ $(grep -c '^pub trial' "$1") -ge 20 ]]; }
# start TABLE NAME: a project of its own for some rows of a table.
start() {
  mkdir "$2"
  cp -R "$dir/openbase" "$2/"
  cp "$1" "$2/openbase/rows"
  cd "$2/openbase"
}
# finish: the whole project once more. Then a row counts.
finish() {
  if [[ ! -s accepted ]]; then return; fi
  library
  check "${mode[@]}" src > check 2>&1 || { tail -n 5 check >&2; return 1; }
  tail -n 1 check
  while read -r id trials; do printf 'PROVED\t%s\t%s comparisons\n' "$id" "$trials"; done < accepted
}

# A loop that only reads.
scan() {
  bun "$here/scans/trace.ts" "$1" && library && normal "src/Look$1.antt" guards > "g$1" && bun "$here/scans/prove.ts" "$1" &&
    mv "Test$1.antt" src/ && library && compared "src/Test$1.antt" && check "src/Test$1.antt"
}
scans() {
  start "$1" "$2"
  cp "$ARRAYS/../new-arrays/Read.antt" "$here"/{Scan,Tie}.antt src/
  # The recorder of arrays/ also has to tell the condition of an ifelse. The step stays as it is.
  sed -e 's/memoryrefget, memoryrefset$/memoryrefget, memoryrefset, ifelse/' \
    -e "s/got (f ∷ vs) ↦ called s f vs/got (f ∷ vs) ↦ elim (builtin_of s.defs f) [ some ifelse ↦ elim vs [ bits _ x ∷ _ ↦ elim as' [ slot j ∷ _ ↦ local_test j x | ssa j ∷ _ ↦ test j x | _ ↦ skip ] | _ ↦ skip ] | _ ↦ called s f vs ]/" \
    "$ARRAYS/src/Trace.antt" > src/Trace.antt
  "${julia[@]}" "$here/scans/learn.jl" rows > learn.log 2>&1 || { tail -n 5 learn.log >&2; return 1; }
  grep '^MISS' learn.log || :
  if [[ ! -s meta ]]; then return; fi
  bun "$here/scans/plan.ts"
  library
  while IFS=$'\t' read -r id _; do
    if normal src/Plans.antt "paths$id" > "p$id" && scan "$id" > "log$id" 2>&1; then
      echo "$id $(grep -c '^pub trial' "src/Test$id.antt")" >> accepted
    else
      printf 'MISS\t%s\t%s\n' "$id" "$(grep -m 1 -E '^error: ' "log$id" | sed 's/^error: //' | cut -c1-120)"
      for f in src/{Look,Cert,Test}"$id.antt"; do if [[ -e $f ]]; then mv "$f" .; fi; done
      library
    fi
  done < meta
  finish
}

# A loop that writes into the vector that it was given.
stores() {
  start "$1" "$2"
  cp "$ARRAYS"/src/{Commit,Paint,Trace}.antt "$ARRAYS/../new-arrays/Splice.antt" src/
  "${julia[@]}" "$here/stores/learn.jl" rows > learn.log 2>&1 || { tail -n 5 learn.log >&2; return 1; }
  grep '^MISS' learn.log || :
  if [[ ! -s meta ]]; then return; fi
  bun "$here/stores/probe.ts"
  mkdir later
  mv src/StoreTrials*.antt later/
  library
  while IFS=$'\t' read -r id _; do
    if normal src/StoreProbes.antt "profile$id" > "w$id" && normal src/StoreProbes.antt "empty$id" > "e$id" &&
      bun "$here/stores/sweep.ts" "$id" > "log$id" 2>&1 && mv "later/StoreTrials$id.antt" src/ && library &&
      compared "src/StoreTrials$id.antt" && check "src/StoreTrials$id.antt" >> "log$id" 2>&1; then
      echo "$id $(grep -c '^pub trial' "src/StoreTrials$id.antt")" >> accepted
    else
      printf 'MISS\t%s\t%s\n' "$id" "$(grep -m 1 -E '^error: ' "log$id" | sed 's/^error: //' | cut -c1-120)"
      for f in src/{Sweep,StoreTrials}"$id.antt"; do if [[ -e $f ]]; then mv "$f" later/; fi; done
      library
    fi
  done < meta
  finish
}

# lot NAME: calls that need valid indices or a permutation are a miss, as the theorems are about arbitrary words. The other rows go to
# three projects side by side. A row counts if AnTT accepts its proof and all its comparisons with Julia.
lot() {
  local out=$dir/$1
  mkdir "$out"
  touch "$out"/{none,scans0,scans1,stores,scans0.log,scans1.log,stores.log}
  awk -F'\t' -v out="$out" '/^#/ { next }
    $2 ~ /^(permute!|invpermute!|invperm!|deleteat!|keepat!)$/ || ($2 ~ /^(getindex|view)$/ && $3 == "ab") {
      print "MISS\t" $1 "\tposition: arbitrary words need an index precondition" > (out "/none"); next }
    $10 == "r" { print > (out "/scans" (++n % 2)); next }
    { print > (out "/stores") }' "$here/$1.tsv"
  local pids=()
  for part in scans0 scans1 stores; do
    if [[ -s $out/$part ]]; then ("${part%[01]}" "$out/$part" "$out/$part.d" > "$out/$part.log" 2> "$out/$part.err") & pids+=("$!"); fi
  done
  for pid in "${pids[@]}"; do wait "$pid" || { tail -n 5 "$out"/*.err >&2; exit 1; }; done
  cat "$out"/{none,scans0.log,scans1.log,stores.log} | awk -F'\t' -v lot="$1" '
    FNR == NR { if ($1 == "PROVED" || $1 == "MISS") { seen[$2]++; said[$2] = ($1 == "PROVED" ? "proved: " : "") $3 } next }
    /^#/ { next }
    { print lot "\t" $1 "\t" $2 "\t" $3 "\t" $5 "@" $6 ":" $7 "\t" $8 " to " $9 "\t" (seen[$1] == 1 ? said[$1] : "no verdict") }' \
    - "$here/$1.tsv" > "$out/results"
  grep -h 'declaration(s)' "$out"/*.log || :
  echo "$1: $(grep -c $'\tproved: ' "$out/results") of $(wc -l < "$out/results") loop bodies have a proof"
}
for name in train shared held-out; do lot "$name"; done
{
  printf '# lot\tid\tcall\targuments\tloop body\tback jump\twhat the scripts say\n'
  cat "$dir"/{train,shared,held-out}/results
} > "$dir/results.tsv"
grep $'^held-out\t.*\tproved: ' "$dir/results.tsv"
cmp "$here/results.tsv" "$dir/results.tsv"
