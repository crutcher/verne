#!/bin/sh
# Each of the two workers is serial. Rebuild inputs before scoring them.
set -eu
cd "$(dirname "$0")"
root="${EVAL_WORK:-/tmp}/basefit"
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
export JULIA=${JULIA:-${JULIAS:-/opt}/julia-1.14.0-rc2/bin/julia}
jl() { timeout 95s "$JULIA" -O1 --startup-file=no --threads=1 --compile=min "$@"; }
replay() {
    for order in forward reverse
    do
        jl calls.jl "$1" "$order" "$2" > "$1/$2-$order.tsv"
    done
}
if [ "$#" = 1 ]; then
    stage=$1
    dir="$root/$stage"
    mkdir -p "$dir"
    case "$stage" in
        first) sample=sample.tsv ;;
        second) sample=second.tsv ;;
        *) exit 1 ;;
    esac
    timeout 95s "$JULIA" -O1 --startup-file=no --threads=1 draw.jl "$stage" > "$dir/draw.tsv"
    cmp "$sample" "$dir/draw.tsv"
    jl extract.jl "$dir" "$sample"
    timeout 95s bun judge.ts "$dir" --variants > "$dir/coverage"
    for i in 1 41 81
    do
        timeout 105s sh oracle.sh "$dir" "$i" "$((i+39))" > "$dir/answers-$i.tsv"
    done
    cat "$dir/answers-1.tsv" "$dir/answers-41.tsv" "$dir/answers-81.tsv" > "$dir/answers.tsv"
    replay "$dir" calls
    replay "$dir" shared
    exit 0
fi

mkdir -p "$root"
printf 'first\nsecond\n' | xargs -P 2 -n 1 sh check.sh
dir="$root/trial"
mkdir -p "$dir"
jl extract.jl "$dir" second.tsv trial
cmp "$root/second/pairs.tsv" "$dir/pairs.tsv"
cp "$root/second/answers.tsv" "$dir/answers.tsv"
timeout 95s bun judge.ts "$dir" --trial > "$dir/coverage"
replay "$dir" calls
for stage in first second trial
do
    echo "$stage"
    grep -vE '^[0-9]+ ' "$root/$stage/coverage"
    bun score.ts "$root/$stage" > "$root/$stage/score"
    grep -v '^open ' "$root/$stage/score"
done
bun audit.ts "$root"
cmp ledger.tsv "$root/ledger.tsv"
jl manual.jl
jl scope.jl trees > "$root/first/scope.txt"
bun scope.ts "$root/first"
test "$(jl scope.jl X)" = true
test "$(jl scope.jl Y)" = false
test "$(jl scope.jl query)" = false
test "$(jl scope.jl call)" = false
timeout 100s "${ANTT:-antt}" check --no-cache -j 2 --process-memory 4GiB src
echo "Certificates and scores in $root"
