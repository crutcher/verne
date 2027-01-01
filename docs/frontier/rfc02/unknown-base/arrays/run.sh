#!/usr/bin/env bash
# Make both draws again, export the images, let the scripts write what they can prove, ask Julia, and check everything from an empty
# cache. Everything is written in a new folder under $WORK, or where mktemp puts it.
#
#     arrays/run.sh [--warm] [--keep] [--mistakes]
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
arrays=$PWD/arrays lots=$(realpath ../unknown-inputs)
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1 PATIENCE=60000
julia=(nice -n 19 "${julia[@]}")
cp src/{Save,Deep,Discover}.antt arrays/src/*.antt "$dir/openbase/src/"
# The same laws for a local variable as for the result of a statement.
sed 's/\.vals/\.slots/g;s/ vals =/ slots =/g' src/Save.antt > "$dir/openbase/src/Slots.antt"
cd "$dir/openbase"

# The draws are made again, and have to be the ones that were committed.
"${julia[@]}" "$arrays/draw.jl" 20261229 "$lots"/{blind-20,next-method}/lot.txt > "$dir/draw.tsv"
cmp "$arrays/draw.tsv" "$dir/draw.tsv"
"${julia[@]}" "$arrays/folds/draw.jl" > "$dir/folds.tsv"
cmp "$arrays/folds/draw.tsv" "$dir/folds.tsv"

# Four images and the comparisons with Julia, side by side.
images() {
  "${julia[@]}" "$arrays/images.jl" src "$dir/draw.tsv" "$@" > "$dir/images$1.log" 2>&1 || { tail "$dir/images$1.log"; return 1; }
  grep '^Batch' "$dir/images$1.log"
}
images 29 27 & controls=$!
{ "${julia[@]}" "$arrays/folds/synth.jl" "$dir/folds.tsv" && "${julia[@]}" "$arrays/folds/writes.jl"; } > "$dir/folds.log" 2>&1 & folds=$!
"${julia[@]}" "$arrays/trials.jl" src/Trials.antt "$dir/draw.tsv" "$dir/folds.tsv" & trials=$!
"${julia[@]}" "$arrays/survey.jl" "$dir/draw.tsv" | tee "$dir/survey"
mapfile -t drawn < <(awk '$1 != "#" && $4 == "try" {print $1}' "$dir/survey")
ids=("${drawn[@]}" 21 22 23 24 25 26 28)
images "${ids[@]}"
wait "$controls"; wait "$trials"
wait "$folds" || { tail "$dir/folds.log"; exit 1; }
grep -E '^(Batch|Skip)' "$dir/folds.log"

check() { nice -n 19 "$ANTT" check -j 2 --step-limit 400000000 --memory-limit 3GiB --process-memory 4GiB "$@"; }
normal() { nice -n 19 "$ANTT" nf -j 2 --step-limit 90000000 --memory-limit 2GiB --process-memory 3GiB "$@" 2>> "$dir/nf.log"; }

library() { for f in src/*.antt; do [[ $f == src/Lib.antt ]] || printf 'pub mod %s\n' "$(basename "$f" .antt)"; done > src/Lib.antt; }

# Known inputs suggest where to split and what to answer. Nothing that these scripts write is trusted.
bun "$arrays/seek.ts" "$dir/draw.tsv" probe "${ids[@]}"
bun "$arrays/folds/probe.ts"
bun "$arrays/folds/write.ts" probe
library
for f in Probes FoldProbes StoreProbes; do check "src/$f.antt" > "$dir/probes.log" 2>&1 || { tail "$dir/probes.log"; exit 1; }; done
for i in "${ids[@]}"; do
  normal src/Probes.antt "profile$i" > "pr$i"
  normal src/Probes.antt "opened$i" > "op$i"
  if ! grep -q address "pr$i"; then normal src/Probes.antt "straight$i" > "st$i"; fi
done
bun "$arrays/seek.ts" "$dir/draw.tsv" build "${ids[@]}"
# The loops of the second draw, findmin, and the two that write. The file "meta" has a line for each loop that synth.jl could describe.
steps() { nice -n 19 "$ANTT" nf -j 2 --step-limit 230000000 --memory-limit 3GiB --process-memory 4GiB "$@" 2>> "$dir/nf.log"; }
mapfile -t folded < <(cut -f 1 meta)
while IFS=$'\t' read -r i _ _ _ _ kind _ _ out _; do
  steps src/FoldProbes.antt "profile$i" > "p$i"
  steps src/FoldProbes.antt "profile${i}e" > "p${i}e"
  if [[ $kind == indexed || $out == exists || $out == every ]]; then steps src/FoldProbes.antt "profile${i}b" > "p${i}b"; fi
done < meta
for i in 1 2; do steps src/StoreProbes.antt "profile$i" > "w$i"; done
bun "$arrays/folds/generate.ts"
bun "$arrays/folds/write.ts"

library
check "${mode[@]}" src > "$dir/check" 2>&1 || { grep -m 10 -E ':[0-9]+:|[1-9][0-9]* rejected|ResourceLimit' "$dir/check" | cut -c1-190; tail -3 "$dir/check"; exit 1; }
tail -1 "$dir/check"
for i in "${ids[@]}"; do
  grep -q 'pub correct :' "src/Case$i.antt"
  echo "Case$i  $(grep '^  answer =' "src/Case$i.antt")"
done
for f in "${folded[@]/#/Fold}" Sweep1 Sweep2 Zero Callback; do grep -q '^pub correct :' "src/$f.antt"; done
grep -q '^pub contains :' src/Predicates.antt
echo "First draw: $(( ${#drawn[@]} + 2 )) of 20 proved: ${drawn[*]}, and with a loop 6 (zero) and 11 (findmin)."
echo "Second draw, of loops: $(( ${#folded[@]} - 1 )) of 12 proved: ${folded[*]::${#folded[@]}-1}."
echo "Outside the draws: seven more calls, fill!(A, x), and any(p, A) for every p that answers in a fixed number of moves."
if [[ $mistakes == no ]]; then exit; fi

# mistake NAME FILE OLD NEW MODULE LEMMA: with NEW for OLD in FILE, AnTT has to refuse LEMMA of MODULE, because its two sides differ.
mistake() {
  local file=src/$2.antt log=$dir/mistake.log
  cp "$file" "$dir/kept"
  [[ $(grep -cF -- "$3" "$file") == 1 ]] || { echo "$1: the place to change isn't there once" >&2; exit 1; }
  OLD=$3 NEW=$4 bun -e 'const f = process.argv[1]; const s = await Bun.file(f).text(); await Bun.write(f, s.replace(process.env.OLD, () => process.env.NEW))' "$file"
  if check "src/$5.antt" > "$log" 2>&1; then echo "$1: AnTT accepted it" >&2; exit 1; fi
  grep -qE "^src/$5.antt:.*TypeMismatch: in .$6.:" "$log" || { echo "$1: refused for another reason" >&2; tail -3 "$log"; exit 1; }
  echo "refused in $5.$6: $1"
  mv "$dir/kept" "$file"
}
mistake 'get(A, i, default) tests i < n instead of i - 1 < n' Case8 'fits = ltb (offset index) n' 'fits = ltb index n' Case8 correct
mistake 'findmin(A) takes the later one of two equal elements' Fold13 \
  'test a i u = ltb (lifted 64 (raw (a (i - 1)))) (lifted 64 (raw (a (u - 1))))' \
  'test a i u = cond (ltb (lifted 64 (raw (a (u - 1)))) (lifted 64 (raw (a (i - 1))))) false true' Fold13 finish
mistake 'argmax(A) takes the later one of two equal elements' Fold1 \
  'test a i u = ltb (lifted 64 (raw (a (u - 1)))) (lifted 64 (raw (a (i - 1))))' \
  'test a i u = cond (ltb (lifted 64 (raw (a (i - 1)))) (lifted 64 (raw (a (u - 1))))) false true' Fold1 finish
mistake 'a loop leaves out its last element' Fold 'reduce update stop zero i u = update i u' 'reduce update stop zero i u = u' Fold walk
mistake 'any(==(k), A) looks for the 3 that the image has' Predicates \
  'contains k = correct (equals k) refl 85 (λ x. equal x (raw k)) (pure k)' \
  'contains k = correct (equals k) refl 85 (λ x. equal x (raw k)) (pure 3)' Predicates contains
# Here the ending alone still has a proof, so that it's the heap that AnTT refuses.
cp "$arrays/Forget.antt" src/
library
check src/Forget.antt > "$dir/mistake.log" 2>&1 || { echo "Forget.antt has to pass as it is" >&2; tail -3 "$dir/mistake.log"; exit 1; }
sed -i 's/^use julia.Known as K$/from julia.Maps use get, put\n&/' src/Orbit.antt
mistake 'the invariant of any(p, A) leaves the words of A open' Orbit 'reset s prev v = record s { tasks' \
  'reset s prev v = record s { heap = elim (get mem s.heap) [ some o ↦ put mem (record o { cells = elim (get mem prev.heap) [ some q ↦ q.cells | none ↦ [] ] }) s.heap | none ↦ [] ]; tasks' Forget heap
grep -qE '^src/Forget.antt: 1 declaration\(s\) admitted, 1 rejected' "$dir/mistake.log"
