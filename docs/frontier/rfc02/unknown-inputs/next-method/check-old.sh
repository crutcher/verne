#!/usr/bin/env bash
# Regenerate the installed tables with the original inputs in scratch.
# Exercise both routes on existing examples outside the measured lot.
# Neither this script nor the measurements start Bazel.
set -euo pipefail
cd "$(dirname "$0")/../.."
scratch=$(mktemp -d "${EVAL_WORK:?set EVAL_WORK}/installed-XXXXXX")
cp -R emit "$scratch/emit"
for other in base-compiled stackless plain-rattle unknown-inputs; do
    ln -s "$PWD/$other" "$scratch/$other"
done
(cd "$scratch/emit" && bun emit.ts --write)
diff -qr emit "$scratch/emit"
(cd unknown-inputs && ./antt.sh check --no-cache -j 2 --process-memory 4GiB src)

root=$PWD
project=$scratch/proof
mkdir "$project"
cp -R unknown-inputs/{src,base,*.ts,antt-project.json} "$project/"
(
    cd "$project"
    bun flatten.ts f
    cmp src/F.antt "$root/unknown-inputs/src/F.antt"
    cp src/ProgramsImage.antt src/ProbeImage.antt
    echo "pub mod ProbeImage" >>src/Lib.antt
    bun flatten.ts --image ProbeImage --dispatch --batch-tests \
        --source programs.jl --line 124 --types 'Vector{Int},Int' -- at_index Candidate
)
(
    cd emit
    bun emit.ts --call "$project/src/ProbeImage.antt" --proof Candidate \
        --source programs.jl --line 124 --types 'Vector{Int},Int' -- at_index
)
test "$("$project/binary/instant" 1 4 5)" = '4 44 0'
test "$("$project/binary/instant" 3 4 5)" = '3 63 1'
echo 'Tables and F unchanged. Both reader exits agree.'
