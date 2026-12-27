#!/usr/bin/env bash
# Run after reviewing the frozen calls for external effects.
set -euo pipefail
cd "$(dirname "$0")"
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
julia=$HOME/.local/opt/julia-1.14.0-rc1/bin/julia
out=$(mktemp -d "${EVAL_WORK:?}/round2-first-XXXXXX")
echo "$out"
nice -n 19 timeout 90 "$julia" -O1 --startup-file=no --threads=1 -C x86-64 -e '
    include("picking.jl")
    for i in 1:20
        t = Picking.ticket(i)
        println(i, "\t", all(x -> x isa Int64, t.args) ? "run" : "input", "\t", t.tt)
    end' > "$out/inputs.tsv"
while read -r id action rest; do
    if [[ $action == run ]]; then
        if TICKET=$id nice -n 19 timeout 115 bash ../run.sh "$PWD/baseline.jl" > "$out/$id.log" 2>&1; then
            echo "$id passed"
        else
            echo "$id stopped ($?)"
        fi
    else
        echo "$id input"
    fi
done < "$out/inputs.tsv"
