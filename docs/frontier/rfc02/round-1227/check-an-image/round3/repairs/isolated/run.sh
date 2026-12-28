#!/bin/bash
# Use a private copy of the exporter for each invocation.
set -euo pipefail
cd "$(dirname "$0")/../../../../../../../.."
source docs/frontier/rfc02/round-1227/check-an-image/env.sh
repairs=$own/round3/repairs
here=$repairs/isolated
work=$(mktemp -d "$work/isolated.XXXXXX")
tree=$work/docs/frontier/rfc02
script=$tree/definition/tools/export.jl
mkdir -p "$tree"/{definition,yardstick} "$work"/{before,ordinary,after}
cp -R "$def"/{src,tools,prelude,table.tsv} "$tree/definition/"
cp "$def/../yardstick/"{lower,wrapped}.jl "$tree/yardstick/"
export TMPDIR=$work
echo "Scratch in $work"
apply_patch_file() { (cd "$work" && git apply "$repairs/$1.patch"); }
if [[ ${1:-} == --stack ]]; then
    echo 'Expect D0988 to write true then false. A warning or leaked driver rules this out.'
    for patch in binders/export start/start lowering/{01-name,02-once,03-edition,04-warnings} streams/streams detours/scope isolated/isolate; do
        apply_patch_file "$patch"
    done
    input=${YARD:-/opt/verne-yardstick/corrected}/in/D0988.in
    julia_rc "$tree/yardstick/lower.jl" --docs "$input" "$work/test.jls" >"$work/lowered" 2>"$work/diagnostic"
    [[ ! -s "$work/diagnostic" ]]
    sed "s|@PATH@|\"$work/test.jls\"|g; s|@DOCS@|true|g" "$tree/yardstick/wrapped.jl" >"$work/D0988.jl"
    julia_rc "$script" --batch "$work/D0988.jl" "$work/after" --isolated >"$work/report" 2>"$work/log" || {
        head -c 850 "$work/log"
        exit 1
    }
    [[ ! -s "$work/log" ]]
    img="$work/after/D0988Image.antt"
    if grep -Eq '^-- detours|Main\.Export\.Toy\.P\b' "$img"; then exit 1; fi
    grep -Fq 'One discovery. A fresh Julia matched' "$img"
    grep -Fq 'struct Nothing empty, (116 ∷ 114 ∷ 117 ∷ 101 ∷ 10 ∷ 102 ∷ 97 ∷ 108 ∷ 115 ∷ 101 ∷ 10 ∷ []), [])' "$img"
    echo 'D0988 matched on both streams with all nine patches applied.'
    exit
fi

echo 'Expect 1 on a fresh call. The ordinary batch should exclude the row after seeing 1 then 2.'
julia_rc -e 'include(ARGS[1]); @assert t001() === 1 && t001() === 2' "$here/hidden.jl"
apply_patch_file start/start
for stage in before ordinary; do
    if [[ $stage == ordinary ]]; then apply_patch_file isolated/isolate; fi
    julia_rc "$script" --batch "$here/hidden.jl" "$work/$stage" > "$work/$stage.txt"
    grep -F 't001: not judged: the toy answers 1, and rc1 answers 2' "$work/$stage.txt"
    grep -Fq '0 calls and 0 throws' "$work/$stage/HiddenImage.antt"
done

echo 'Expect the isolated row to say 1. Follow its helper literal and require a starting cell of 0.'
julia_rc "$script" --batch "$here/hidden.jl" "$work/after" --isolated >"$work/report" 2>"$work/log" || {
    head -c 850 "$work/log"
    exit 1
}
[[ ! -s "$work/log" ]]
img="$work/after/HiddenImage.antt"
grep -Fq 'One discovery. A fresh Julia matched' "$img"
grep -F 'bits Int64 1, [], [])  -- 0 t001()' "$img"
# The only Ref literal belongs to next_count. Its object number is local to this image.
slot=$(sed -nE 's/^.*lit \(ref RefValue⟨Int64⟩ \(start ([0-9]+)\)\).*$/\1/p' "$img")
[[ $slot =~ ^[0-9]+$ ]]
grep -F "(start $slot, record { type = RefValue⟨Int64⟩;" "$img" | grep -F 'cells = [ some (bits Int64 0) ]'

echo 'Any image for changed roots, multiple entries, exceptions or nonrepeatable output fails the check.'
expect_refusal() {
    local file=$1 why=$2 status=0 name
    name=$(basename "$file" .jl)
    julia_rc "$script" --batch "$file" "$work/after" --isolated >"$work/$name.log" 2>&1 || status=$?
    if [[ $status != 1 || -e "$work/after/${name^}Image.antt" ]] ||
       ! grep -Fq "$why" "$work/$name.log"; then
        head -c 1000 "$work/$name.log"
        exit 1
    fi
    echo "$name refused. $why."
}
expect_refusal "$own/cases/state.jl" 'a program global changed during export'
expect_refusal "$repairs/start/mixed.jl" 'isolation requires exactly one test'
expect_refusal "$here/throws.jl" 'isolation cannot certify an exception'
expect_refusal "$here/pid.jl" 'discovery disagrees with fresh Julia'

source "$here/counter.sh"
