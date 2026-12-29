#!/bin/sh
# Run in a fresh directory. Fail on a changed draw, proof, call or ledger.
set -eu
cd "$(dirname "$0")"
root=$PWD
export JULIA=${JULIA:-julia} JULIA_LOAD_PATH=@stdlib
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
ANTT=${ANTT:-antt}
: "${RATTLE:?Set RATTLE to the absolute path of the Rattle checkout}"
: "${YARDSTICK:?Set YARDSTICK to the absolute path of the yardstick archive}"
case ${1:-} in
    "") cache=--no-cache ;;
    --warm) cache="" ;;
    *) echo "Usage: sh check.sh [--warm]" >&2; exit 2 ;;
esac
out=$(mktemp -d "${EVAL_WORK:-${TMPDIR:-/tmp}}/subtype.XXXXXXXX")
export TMPDIR=$out
echo "Outputs in $out"
mkdir "$out/old" "$out/fresh" "$out/wider" "$out/values" "$out/rules" "$out/src"
cp src/*.antt "$out/src/"
sed "s|@RATTLE@|$RATTLE|g" antt-project.json.in > "$out/antt-project.json"
sample() {
    timeout 120 "$JULIA" -O1 --startup-file=no --threads=1 --compiled-modules=existing "$@"
}
minimal() {
    sample --compile=min "$@"
}
sample -e '@assert VERSION == v"1.14.0-rc2" && Sys.WORD_SIZE == 64'
echo "Counting stored definitions"
sample census/methods.jl > "$out/methods.tsv"
cmp census/methods.tsv "$out/methods.tsv"
sample census/sources.jl "$out/methods.tsv" > "$out/sources.tsv"
cmp census/sources.tsv "$out/sources.tsv"
head -1 "$out/sources.tsv"
sample yard/programs.jl > "$out/programs.tsv"
cmp yard/programs.tsv "$out/programs.tsv"
grep -E '^(Base|stdlib).*methods|^all' "$out/methods.tsv" "$out/programs.tsv"
sample census/tests.jl > "$out/tests.txt"
cmp census/tests.txt "$out/tests.txt"

echo "Testing method calls and laws"
if [ -z "${JULIA110:-}" ]; then echo "Skipping Julia 1.10.11 (JULIA110 unset)"; fi
for suite in rulings challenge; do
    sh "$suite/run.sh" > "$out/$suite.txt"
    # Optional comparison builds print their own blocks after the rc2 block.
    cp "results/$suite.txt" "$out/expected"
    if [ -n "${JULIA110:-}" ]; then cat "results/$suite-1.10.txt" >> "$out/expected"; fi
    cmp "$out/expected" "$out/$suite.txt"
done

cd base
export FRESH=0 WIDER=0
emit() {
    timeout 30 bun compile.ts "$out/$1" "$out" "$2"
    echo "pub mod $2" >> "$out/src/Lib.antt"
}
echo "Rebuilding the earlier draw"
sample draw.jl second > "$out/second.tsv"
cmp second.tsv "$out/second.tsv"
minimal extract.jl "$out/old" second.tsv
timeout 105 bun judge.ts "$out/old" --ablate > "$out/old/search"
emit old Old

echo "Rebuilding the sealed draw"
export FRESH=1
sample fresh.jl > "$out/fresh.tsv"
cmp fresh.tsv "$out/fresh.tsv"
minimal extract.jl "$out/fresh" fresh.tsv
timeout 105 bun judge.ts "$out/fresh" > "$out/fresh/search"
emit fresh Fresh

echo "Repeating the same questions after widening the search"
export WIDER=1
minimal extract.jl "$out/wider" fresh.tsv
cmp "$out/fresh/pairs.tsv" "$out/wider/pairs.tsv"
for file in values parents pairs; do
    cp "$out/fresh/$file.tsv" "$out/rules/"
    cp "$out/wider/$file.tsv" "$out/values/"
done
WIDER=0 timeout 105 bun judge.ts "$out/values" > "$out/values/search"
timeout 105 bun judge.ts "$out/rules" > "$out/rules/search"
timeout 105 bun judge.ts "$out/wider" > "$out/wider/search"
emit wider Wider
echo "Checking the rule and all inclusion proofs"
(cd "$out" && timeout 180 "$ANTT" check $cache -j 1 --process-memory 4GiB src)

# The reference sees the original pair, one direction per fresh process.
compare() {
    d="$out/$1"
    minimal calls.jl "$d" forward calls > "$d/forward"
    minimal calls.jl "$d" reverse calls > "$d/reverse"
    if [ "$1" = wider ]; then
        cp "$out/fresh/answers.tsv" "$d/"
    else
        # Run two independent queries at once. Join in draw order.
        seq 1 "$2" | xargs -P 2 -n 1 sh oracle.sh "$d"
        for i in $(seq 1 "$2"); do
            cat "$d/answer.$i"
        done > "$d/answers.tsv"
    fi
    timeout 30 bun score.ts "$d" "$1" > "$d/comparison"
    grep "^$1 total" "$d/comparison"
    cmp "$root/results/$3.tsv" "$d/results.tsv"
}
echo "Replaying counterexamples and asking Julia for each direction"
export FRESH=0 WIDER=0
compare old 120 old
export FRESH=1
compare fresh 50 new
export WIDER=1
compare wider 0 wider
bun causes.ts "$out"
cmp "$root/results/causes.tsv" "$out/causes.tsv"
echo "All checks passed"
