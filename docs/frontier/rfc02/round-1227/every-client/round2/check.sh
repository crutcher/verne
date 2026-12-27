#!/usr/bin/env bash
# Run with nice -n 19. Leave the generated project in scratch space.
set -euo pipefail
cd "$(dirname "$0")"
src=$PWD
export GIT_NO_LAZY_FETCH=1
work=$(bun ../stage.ts --specs)
echo "Project in $work"
cd "$work"
mkdir src
cp "$src/Learn.antt" src/
echo 'pub mod Learn' >src/Lib.antt
function limited_antt() {
    timeout -k 1 110s "${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}" \
        "$1" -j 1 --process-memory 4GiB "${@:2}"
}
limited_antt nf --whole src/Learn.antt trained >answers
{
    echo 'from std.List use [], ◌∷◌'
    echo 'from std.Option use some, none'
    echo 'from julia.Rows use holds, fails'
    echo 'from own.Learn use Script'
    printf 'abbrev pub script : Script\nscript = '
    cat answers
} >src/Frozen.antt
cp "$src/../../../from-text/src/Open.antt" "$src/../src/File.antt" src/
cp "$src"/{Lib,Replay,Collision,Emit}.antt src/
grep -oE 'julia.Rows.runs|holds|fails' answers | sort | uniq -c
limited_antt check --no-cache src
# Emit the checked bytes and compare the two files in separate Julia modules.
limited_antt nf --whole src/Emit.antt emit | grep -oE '[0-9]+' | awk '{printf "%c", $1}' > residual.jl
echo 'p(x::Int64) = x + 3' | cmp - residual.jl
cat residual.jl
export JULIA_PKG_OFFLINE=true OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
timeout -k 1 30s "${JULIA_RC1:-$HOME/.local/opt/julia-1.14.0-rc1/bin/julia}" \
    -O1 --startup-file=no --threads=1 -e '
    module Original
    include(ARGS[1])
    end
    include("residual.jl")
    xs = (40, -1, typemax(Int64), typemin(Int64))
    @assert Original.p.(xs) === p.(xs)
    println(p.(xs))' "$src/../../../definition/tools/programs/push.jl"
