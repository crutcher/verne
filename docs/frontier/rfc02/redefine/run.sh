#!/usr/bin/env bash
# Check the proofs before reading the computed values.
set -euo pipefail
cd "$(dirname "$0")"
: "${EVAL_WORK:?set EVAL_WORK to a scratch folder}"
julia=${JULIA:-$HOME/.local/opt/julia-1.14.0-rc1/bin/julia}
./check.sh --no-cache src
# A broader overload does not replace the Int64 method. Keep this
# control separate from the program that replaces the same signature.
control=$(nice -n 19 "$julia" -O1 --startup-file=no --threads=1 -e '
    g(x::Int64) = x * 2
    f(x::Int64) = g(x) + 0
    before = f(11)
    g(x) = x * 20
    println(before, " ", f(11))
')
echo "rc1 with a broader overload    $control"
[[ "$control" == "22 22" ]] || { echo "Unexpected overload result" >&2; exit 1; }
values=$(nice -n 19 "$julia" -O1 --startup-file=no --threads=1 program.jl)
echo "rc1      $values"
words=$(./check.sh nf src/Report.antt words)
echo "AnTT     $words"
[[ "$words" == "(${values// /, })" ]] || { echo 'The five answers differ.' >&2; exit 1; }
echo 'Hits, calls and (world, multiplier or zero) for the full run'
./check.sh nf src/Report.antt hits
echo 'Hits by move budget, 0 through 40'
./check.sh nf src/Report.antt budgets

nice -n 19 bazel build --jobs=2 //docs/frontier/rfc02/redefine/bench //docs/frontier/rfc02/emit/bench
raw=$(mktemp "$EVAL_WORK/redefine.XXXXXXXX.tsv")
nice -n 19 bun bench/measure.ts > "$raw"
echo "Raw trials in $raw"
