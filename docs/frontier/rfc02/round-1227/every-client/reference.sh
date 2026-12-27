#!/usr/bin/env bash
# Compare the concrete file and check signed overflow and the wrap from all ones to zero.
set -euo pipefail
cd "$(dirname "$0")"
out=$(mktemp -d "${EVAL_WORK:?Set EVAL_WORK}/reference-XXXXXX")
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1 JULIA_PKG_OFFLINE=true
cat calls.jl > "$out/call.jl"
echo 't001()' >> "$out/call.jl"
printf '42\n99\n' > "$out/expected"
rc1=${JULIA_RC1:-$HOME/.local/opt/julia-1.14.0-rc1/bin/julia}
rc2=${JULIA_RC2:-$HOME/.local/opt/julia-1.14.0-rc2/bin/julia}
for julia in "$rc1" "$rc2"; do
    timeout 30s "$julia" -O1 --startup-file=no --threads=1 "$out/call.jl" > "$out/out" 2> "$out/err"
    cmp "$out/out" "$out/expected"
    test ! -s "$out/err"
    echo "$julia"
    od -An -tu1 "$out/out"
done
timeout 30s "$rc2" -O1 --startup-file=no --threads=1 -L calls.jl \
    -e 'println((via(false), via(true), pick(typemax(Int64)), pick(-1)))'
