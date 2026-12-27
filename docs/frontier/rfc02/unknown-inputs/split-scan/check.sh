#!/usr/bin/env bash
# Check the generated statements as well as the presence of the new cases.
set -euo pipefail
cd "$(dirname "$0")/.."
here=$PWD
export RATTLE=${RATTLE:-$(git rev-parse --path-format=absolute --git-common-dir)/../../rattle}
export ANTT=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
work=$(mktemp -d "${EVAL_WORK:?set EVAL_WORK}/pieces-XXXXXX")
echo "$work"
export EVAL_WORK=$work TMPDIR=$work
ln -s "$here/../definition" "$work/definition"
mkdir "$work/project"
cp -R src base *.ts antt.sh split-scan/example.jl "$work/project/"
cd "$work/project"
bash antt.sh --version
echo 'pub mod ExampleImage' >> src/Lib.antt
EXPORT_PATHS=1 "${JULIA:-$HOME/.local/opt/julia-1.14.0-rc1/bin/julia}" -O1 --startup-file=no --threads=1 -C x86-64 \
  "$work/definition/tools/export.jl" --batch example.jl src | tee export.log
grep -q '0 programs left out' export.log
whole() {
  bun flatten.ts --image ExampleImage --dispatch --batch-tests --float-terms --split-scan \
    --source example.jl --line "$(grep -n "^$1(" example.jl | cut -d: -f1)" --types Int -- "$1" Candidate
  bun "$here/next-method/whole.ts"
  "$ANTT" check -j 2 --process-memory 6GiB src/Whole.antt
}
whole quotient
grep -q '^piece1 :' src/Candidate.antt
grep -q '^plain .*division_ok .*DivideError' src/Candidate.antt
whole boxes
grep -q '^plain .*birth_cells .*earlier ' src/Candidate.antt
whole message
grep -q '^plain .*raised_value .*image_ref' src/Candidate.antt
whole empty_length
grep -q '^plain .*birth_cells .*item .*earlier ' src/Candidate.antt
