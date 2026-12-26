#!/bin/bash
# Build the measurement program directly from source. The compiler's
# quick build skips proofs. The separate check covers the library.
set -euo pipefail
scratch=$(cd "${EVAL_WORK:?set EVAL_WORK to a scratch directory}" && pwd)
if [[ -n ${RATTLE:-} ]]; then RATTLE=$(cd "$RATTLE" && pwd); fi
cd "$(dirname "$0")"
main=$(cd "$(git rev-parse --path-format=absolute --git-common-dir)/.." && pwd)
rattle=${RATTLE:-$main/../rattle}/rattle
out=$(mktemp -d "$scratch/timing.XXXXXXXX")
export TMPDIR=$out
driver=$PWD/src/main.rt
cd "$rattle"
std=core,os,access,heap,global,alloc,std
crates=()
deps=
for c in ${std//,/ }; do
  crates+=("$c=library/$c/src/lib.rt$deps")
  deps="$deps,$c"
done
nice -n 19 build/rattle build --unproved --threads 2 -O3 --crate-name main --output "$out/bench" \
  --library-crates "$std" "${crates[@]}" "main=$driver$deps"
nice -n 19 "$out/bench" | tee "$out/counts"
awk '
NR == 1 { next }
NF != 9 || ($1 != 100 && $1 != 10000) || $2 * $1 != 2000000 || $5 != 4000000 ||
    $8 != $5 * (3 * $1 - 2) / 8 || $9 != $5 * ($1 - 1) / 2 { bad = 1 }
{ n[$1]++ }
END { if (bad || n[100] != 5 || n[10000] != 5) exit 1 }
' "$out/counts"
# Report the middle of five samples separately for each operation.
median() {
  awk -v n="$1" -v col="$2" '$1 == n { print $col }' "$out/counts" | sort -n | sed -n '3p'
}
echo 'Median ns per operation'
echo 'entries build history binding bucket'
for n in 100 10000; do
  awk -v n="$n" -v b="$(median "$n" 3)" -v h="$(median "$n" 4)" \
      -v v="$(median "$n" 6)" -v p="$(median "$n" 7)" \
    'BEGIN { printf "%d %.2f %.2f %.2f %.2f\n", n, b * n / 2000000, h * n / 2000000, v / 4000000, p / 4000000 }'
done
