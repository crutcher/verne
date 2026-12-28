#!/bin/bash
# One rc1 process at a time. Do all writes in private scratch copies.
set -euo pipefail
cd "$(dirname "$0")/../../../../../../../.."
source docs/frontier/rfc02/round-1227/check-an-image/env.sh
repair=$own/round3/repairs/start
work=$(mktemp -d "$work/start.XXXXXX")
tree=$work/docs/frontier/rfc02
copy=$tree/definition
exporter=$copy/tools/export.jl
mkdir -p "$copy" "$work/before" "$work/after"
cp -R "$def"/{src,tools,prelude,table.tsv} "$copy/"
apply_start() { (cd "$work" && git apply "$repair/start.patch"); }
echo "Copy in $work"
if [[ ${1:-} == --setup ]]; then
    echo 'Expect the existing setup tests to pass, including refusal after a setup mutation.'
    mkdir -p "$tree/yardstick"
    cp "$def/../yardstick/"{lower,wrapped}.jl "$tree/yardstick/"
    apply_start
    julia_rc "$copy/tools/test_setup.jl"
    exit
fi

echo 'Expect true on fresh calls and false from the old exporter, except on the control.'
for file in "$own/cases/state.jl" "$own/cases/edge.jl" "$repair/control.jl"; do
    base=$(basename "$file" .jl)
    julia_rc -e 'include(ARGS[1]); @assert t001() === true' "$file"
    julia_rc "$exporter" --batch "$file" "$work/before" >"$work/$base.before"
    value=0
    if [[ $base == control ]]; then value=1; fi
    grep -F "bits Bool $value, [], [])  -- 0 t001()" "$work/given/${base^}Image.antt"
done
julia_rc -e 'include(ARGS[1]); @assert flip() === true' "$repair/lamp.jl"
julia_rc "$exporter" "$repair/lamp.jl" 'flip()' LampImage >"$work/lamp.before"
mv "$copy/src/LampImage.antt" "$work/before"
grep -F 'rc1 answers false' "$work/given/LampImage.antt"

echo 'Expect every changed root to stop the export immediately after toy discovery.'
apply_start
julia_rc "$repair/graphs.jl" "$exporter"
refusal() {
    local case_name=$1 path=$2 result=0
    shift 2
    julia_rc "$exporter" "$@" > "$work/$case_name.after" 2>&1 || result=$?
    if [[ $result != 1 || -e $path ]] ||
       ! grep -Fq 'a program global changed during export' "$work/$case_name.after" ||
       ! grep -Fq 'checked_run(run::typeof(Main.Export.toy!)' "$work/$case_name.after"; then
        head -c 900 "$work/$case_name.after"
        exit 1
    fi
    echo "$case_name stopped after toy discovery. No image."
}
for file in "$own/cases/state.jl" "$own/cases/edge.jl" "$repair/mixed.jl"; do
    base=$(basename "$file" .jl)
    refusal "$base" "$work/after/${base^}Image.antt" --batch "$file" "$work/after"
done
refusal lamp "$copy/src/LampImage.antt" "$repair/lamp.jl" 'flip()' LampImage
echo 'Expect the control to remain true.'
julia_rc "$exporter" --batch "$repair/control.jl" "$work/after" > "$work/control.after"
grep -F 'bits Bool 1, [], [])  -- 0 t001()' "$work/after/ControlImage.antt"
