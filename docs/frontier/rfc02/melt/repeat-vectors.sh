#!/usr/bin/env bash
# Run here with nice -n 19. Keep all generated inputs and results in
# scratch. Only the tables go to stdout.
set -euo pipefail
cd "$(dirname "$0")"
archive=../../../../desk/own/vectors
draws() {
  bun screen.ts draw vector-pool.jsonl | cmp - first.jsonl
  bun screen.ts draw vector-pool.jsonl first.jsonl | cmp - second.jsonl
}
if [[ ${1:-} == --read ]]; then
  draws
  exec bun vector-tables.ts "$archive"
fi

: "${EVAL_WORK:?Set EVAL_WORK to an absolute scratch directory}"
export JOBS=1 PATIENCE=20000 TMPDIR="$EVAL_WORK" VECTORS="$EVAL_WORK/vectors"
mkdir -p "$VECTORS" "$EVAL_WORK/llvm"
julia_rc() {
  timeout -k 2s 598s "${JULIA:-julia}" -O1 --startup-file=no --threads=1 -C x86-64 "$@"
}
disassemble() {
  bun llvm-inputs.ts "$1" > "$EVAL_WORK/dispatch.tsv"
  julia_rc llvm.jl "$EVAL_WORK/llvm" < "$EVAL_WORK/dispatch.tsv"
  bash llvm-lines.sh "$EVAL_WORK/llvm" > "$EVAL_WORK/llvm.txt"
}
if [[ ${1:-} == --llvm ]]; then
  disassemble "$archive"
  exit
fi

# The three image paths are for separate AnTT projects.
STARTS=$(bun prepare.ts)
IMAGES=$(bun images.ts)
export STARTS IMAGES
bun census.ts > "$EVAL_WORK/census.jsonl"
bun screen.ts upper >&2
for i in 0 1 2 3 4; do
  julia_rc vectors.jl "$VECTORS" "$i" >&2
done
VECTOR_IMAGES=$(bun vectors.ts)
export VECTOR_IMAGES
bun screen.ts > "$EVAL_WORK/short"
bun screen.ts extend "$EVAL_WORK/short" > "$EVAL_WORK/more"
cat "$EVAL_WORK/short" "$EVAL_WORK/more" | cmp - vector-pool.jsonl
draws

# The first paired run and the longer checks are separate from both
# blind scores. A follow-up cannot replace the original outcome.
trial() {
  local file="$1.jsonl" phase=$2 key=$3
  bun trial.ts "$file" "$phase" "$key" >&2
  bun trial.ts "$file" "$phase" "$key-long" all "$EVAL_WORK/$key.jsonl" >&2
  for id in "$key" "$key-long"; do
    bun cost.ts "$file" "$EVAL_WORK/$id.jsonl" > "$EVAL_WORK/$id-cost.jsonl"
  done
}
trial first numeric blind
trial first repair fit
trial second repair test
bun cost.ts census "$EVAL_WORK/census.jsonl" > "$EVAL_WORK/census-cost.jsonl"
for index in 17 40 42 59 69; do
  timeout -k 2s 598s bun measure.ts "$index" repair
done > "$EVAL_WORK/earlier.jsonl"
bun operations.ts >&2
for test in 'headers.ts repair' 'guards.ts identity' 'guards.ts'; do
  timeout -k 2s 598s bun $test >&2
done
disassemble "$EVAL_WORK"
bun vector-tables.ts "$EVAL_WORK"
