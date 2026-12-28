#!/bin/bash
# Optional cost comparison. Supply the directory printed by run.sh.
set -euo pipefail
cd "$(dirname "$0")/../../../../../.."
source docs/frontier/rfc02/round-1227/check-an-image/env.sh
src=$own/round3
from=${1:?supply the completed project}
work=$(mktemp -d "$work/four.XXXXXX")
echo "Comparison in $work"
mkdir "$work/src"
cp "$from/antt-project.json" "$work/"
cp "$src/Trace.antt" "$work/src/"
printf 'pub mod Trace\n' > "$work/src/Lib.antt"
cat > "$work/src/Batch.antt" <<'ANTT'
from std.List use List, [], ◌∷◌
from own.Trace use Log
from julia.State use struct, empty
ANTT
echo 'Expect identical terms and less CPU time in a group of four. Reject incomplete readings or excessive memory.'
normal() {
    local name=$1 file=$2 path=$3
    (cd "$path" && /usr/bin/time -o "$work/$name.cost" -f '%e seconds real, %U user, %S system, %M KiB peak' \
        timeout 110s nice -n 19 "$antt" nf --whole --no-cache -j 1 --step-limit 200000000000 --process-memory 2GiB "src/$file.antt" report) \
        > "$work/$name.out" 2> "$work/$name.err" || { head -c 920 "$work/$name.err"; exit 1; }
    printf '%s ' "$name"
    cat "$work/$name.cost"
}
mapfile -t ids < <(head -4 "$from/selected" | cut -f1)
for i in 0 1 2 3; do
    id=${ids[i]}
    dir="$from/raw/$id"
    cp "$dir/src/${id}Image.antt" "$work/src/"
    cp "$dir/src/See.antt" "$work/src/See$i.antt"
    printf 'pub mod %sImage\npub mod See%s\n' "$id" "$i" >> "$work/src/Lib.antt"
    echo "use own.See$i as S$i" >> "$work/src/Batch.antt"
done
echo 'pub mod Batch' >> "$work/src/Lib.antt"
cat >> "$work/src/Batch.antt" <<'ANTT'
abbrev pub report : List Log
report = [ S0.report, S1.report, S2.report, S3.report ]
ANTT
normal four Batch "$work"
for id in "${ids[@]}"; do
    normal "$id" See "$from/raw/$id"
    cmp "$work/$id.out" "$from/raw/$id/trace"
done
# The only change in the expected print is the outer list constructor.
for id in "${ids[@]}"; do
    tr -d '\n' < "$work/$id.out"
    printf ' ∷ '
done > "$work/expected"
printf '[]\n' >> "$work/expected"
cmp "$work/expected" "$work/four.out"
echo 'Four cold normal forms, byte for byte.'
