#!/bin/bash
# Regenerate all evidence. Each image and each reader has a separate process.
set -euo pipefail
cd "$(dirname "$0")/../../../../../.."
source docs/frontier/rfc02/round-1227/check-an-image/env.sh
work=$(mktemp -d "$work/worlds.XXXXXX")
echo "Project in $work"
source docs/frontier/rfc02/round-1227/check-an-image/round2/prepare.sh
cat "$work/selected"
echo 'Expect four FieldErrors and one immutable-struct error, with no program output.'
while read -r id size file; do
    julia_rc -e 'try include(ARGS[1]); catch e; e isa LoadError || rethrow(); showerror(stdout,e.error); println(); end' "$file" \
        >"$work/$id.reference" 2>"$work/$id.stderr"
    [[ ! -s "$work/$id.stderr" ]]
    cmp "${file%.jl}.out" "$work/$id.reference"
done <"$work/selected"

echo 'Expect method creation in every trace. Stop on a missing trace, inconsistent world or unsupported body.'
source "$src/discover.sh"
echo 'Expect a new winner at every constructor installation. Refuse any earlier match.'
echo 'Probe names after the run. Expect rc1 to see each name one world earlier than the definition.'
TIMEFORMAT='%3R'
while read -r id size file; do
    # Charge startup, JIT, parsing, loading, checking and writing to this case.
    { time julia_rc "$src/check.jl" "$file" "$work" "$id" 2>"$work/$id.reader"; } 2>"$work/$id.seconds" || {
        head -c 1200 "$work/$id.reader"
        exit 1
    }
    [[ ! -s "$work/$id.reader" ]] || { head -c 1200 "$work/$id.reader"; exit 1; }
    printf '%s reader %s s\n' "$id" "$(cat "$work/$id.seconds")"
    echo "pub mod Proof$id" >>"$work/src/Lib.antt"
done <"$work/selected"
source "$src/catalogue.sh"
cmp "$src/calls.tsv" "$work/calls.tsv"
echo 'Expect the first-world gate to stop and the complete gate to reproduce each exception.'
echo 'Refuse any difference in ticket order or top-level entry positions.'
check_antt --step-limit 200000000000 "$@" src >"$work/check" 2>&1 || {
    grep -E 'TypeMismatch|ResourceLimit|error:|: [^ ]+:' "$work/check" | cut -c1-180 | head -15 || true
    tail -5 "$work/check" | cut -c1-200
    exit 1
}
grep -E '^src/Proof|^antt-project.json: 1' "$work/check" | cut -c1-170
