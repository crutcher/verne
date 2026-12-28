#!/usr/bin/env bash
# Run from anywhere. Keep the generated proof and Julia file side by side.
# With one ID, check first, then leave stdout and exit status to Verne.
set -euo pipefail
cd "$(dirname "$0")"
here=$PWD
yard=${YARD:-/opt/verne-yardstick/corrected}
verne=$yard/../main-pace/verne-head
julia=${JULIA_RC1:-$HOME/.local/opt/julia-1.14.0-rc1/bin/julia}
antt=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
export GIT_NO_LAZY_FETCH=1 OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1 JULIA_PKG_OFFLINE=true
work=$(mktemp -d "${EVAL_WORK:?set EVAL_WORK to an existing scratch directory}/sessions.XXXXXXXX")
echo "Project in $work" >&2
(cd "$yard/../main-pace"; sha256sum --quiet -c "$here/pinned.sha256")
bun target.ts "$work"
if [[ $# == 0 ]]; then
    bun draw.ts "$yard" ../../../yardstick >"$work/selected.tsv"
    cmp lot.tsv "$work/selected.tsv"
elif [[ $# == 3 && $1 == --vectors ]]; then
    grep "^D0534[[:space:]]" lot.tsv >"$work/selected.tsv"
elif [[ $# == 1 && $1 =~ ^D[0-9]{4}$ ]]; then
    grep "^$1[[:space:]]" lot.tsv >"$work/selected.tsv" || { echo "No image selected for $1" >&2; exit 1; }
else
    echo "Use check.sh [D0426] or check.sh --vectors 1,2 1,2,3" >&2
    exit 1
fi
cd "$work"
# Reject drift in the input, image, method selector and definition.
awk 'NR==FNR { ids[$1]=1; next }
    $2 ~ /^definition(-repaired)?\// {print; next}
    {for (id in ids) if ($2=="in/" id ".in" || $2=="images/" id "Image.antt" ||
         $2=="images/Run" id ".antt") {print; break}}' selected.tsv "$yard/SHA256SUMS" >inputs
test "$(grep -Ec '  (images|in)/' inputs)" -eq "$((3*$(wc -l <selected.tsv)))"
(cd "$yard"; sha256sum --quiet -c "$work/inputs")
if [[ $# != 3 ]]; then timeout -k 1 60s "$julia" -O1 --startup-file=no --threads=1 -C x86-64 "$here/lower.jl" "$yard" "$work"; fi
bun "$here/source.ts" "$yard" "$work/many"
bun "$here/join.ts" "$work" "${1-}" >&2
flags=()
if [[ ${FRESH:-0} == 1 ]]; then flags+=(--no-cache); fi
checks=(src/Batch*.antt)
if [[ $# == 3 ]]; then
    bun "$here/vectors.ts" "$2" "$3"
    checks=(src/Pairs.antt)
elif [[ $# == 0 ]]; then
    bun "$here/vectors.ts"
    checks+=(src/Pairs.antt)
elif [[ -f src/Both.antt ]]; then
    checks+=(src/Both.antt)
fi
sha256sum *.jl >candidates
for file in "${checks[@]}"; do
    log=$(basename "$file").log
    if ! timeout -k 1 115s "$antt" check -j 1 --process-memory 4GiB "${flags[@]}" "$file" >"$log" 2>&1; then
        head -c 1200 "$log" >&2
        exit 1
    fi
    grep "$file: .*admitted, 0 rejected, 0 with holes" "$log" | cut -d';' -f1 >&2
done
sha256sum --quiet -c candidates
if [[ $# == 3 ]]; then exec timeout -k 1 8s "$verne" "$work/pair0.jl"; fi
if [[ $# == 1 ]]; then exec timeout -k 1 8s "$verne" "$work/$1.jl"; fi
awk 'NR==FNR {ids["rc1/"$1".json"]=1; next} $2 in ids' selected.tsv "$yard/SHA256SUMS" >refs
test "$(wc -l <refs)" -eq 20
(cd "$yard"; sha256sum --quiet -c "$work/refs")
tar --zstd -xf "$yard/../main-pace/d-variants.tar.zst" in-plain in-show
bun "$here/binary.ts" "$yard" "$work"
bun "$here/observations.ts" "$yard"
mkdir rest
bun "$here/draw.ts" "$yard" "$here/../../../yardstick" --rest >rest/selected.tsv
timeout -k 1 60s "$julia" -O1 --startup-file=no --threads=1 -C x86-64 "$here/lower.jl" "$yard" "$work/rest" 2>rest/skips
test "$(wc -l <rest/selected.tsv)" -eq 53
test "$(wc -l <rest/skips)" -eq 53
test -z "$(find rest -name '*.jl' -print -quit)"
echo 'First stops on 53 further sessions'
awk '{print $2}' rest/skips | sort | uniq -c
