#!/usr/bin/env bash
# Two examples outside the draw. The old export has no body for the
# untaken call. The new one must give a theorem including that branch.
set -euo pipefail
cd "$(dirname "$0")/.."
here=$PWD
export RATTLE=${RATTLE:-$(git rev-parse --path-format=absolute --git-common-dir)/../../rattle}
export ANTT=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
julia=("${JULIA:-$HOME/.local/opt/julia-1.14.0-rc1/bin/julia}" -O1 --startup-file=no --threads=1 -C x86-64)
work=$(mktemp -d "${EVAL_WORK:?set EVAL_WORK}/examples-XXXXXX")
echo "$work"
export EVAL_WORK=$work TMPDIR=$work
ln -s "$here/../definition" "$work/definition"
mkdir "$work/project"
cp -R src base *.ts antt.sh blind-20/example.jl "$work/project/"
cd "$work/project"
bash antt.sh --version
echo 'pub mod ExampleImage' >> src/Lib.antt
generate() {
    timeout -k 2 600 bun flatten.ts --image ExampleImage --dispatch --batch-tests --float-terms \
        --source example.jl --line "$1" --types Int -- "$2" Candidate
}
whole() {
    bun "$here/next-method/whole.ts"
    timeout -k 2 600 "$ANTT" check -j 1 --process-memory 4GiB src/Whole.antt
}
guard=$(grep -n '^guarded(' example.jl | cut -d: -f1)
calc=$(grep -n '^calc(' example.jl | cut -d: -f1)
for follow in 0 1; do
    EXPORT_PATHS=$follow timeout -k 2 600 "${julia[@]}" "$work/definition/tools/export.jl" --batch example.jl src
    if [[ $follow == 0 ]]; then
        if generate "$guard" guarded > "$work/stop" 2>&1; then exit 1; fi
        grep -E 'missing method in image|old method not ruled out' "$work/stop"
    else
        generate "$guard" guarded
        grep -q '^plain .*thrown ' src/Candidate.antt
        whole
        generate "$calc" calc
        grep -q '^plain .*fp_test .*fp_word ' src/Candidate.antt
        whole
    fi
done
