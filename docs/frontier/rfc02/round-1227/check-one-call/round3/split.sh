#!/usr/bin/env bash
# Add the new proofs only to the scratch project from the current run.
set -euo pipefail
cd "$(dirname "$0")"
here=$PWD
antt=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
julia=$HOME/.local/opt/julia-1.14.0-rc1/bin/julia
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
cd "${1:?give the path of the fresh scratch project}"
cp "$here/Probe.antt" src/
grep -qx 'pub mod Probe' src/Lib.antt || echo 'pub mod Probe' >> src/Lib.antt
nice -n 19 timeout 80 "$antt" nf -j 2 --process-memory 4GiB --whole src/Probe.antt schedule | tee schedule.txt
cp "$here/Split.antt" src/
nice -n 19 timeout 25 "$julia" -O1 --startup-file=no --threads=1 -C x86-64 "$here/certify.jl" schedule.txt >> src/Split.antt
grep -qx 'pub mod Split' src/Lib.antt || echo 'pub mod Split' >> src/Lib.antt
cp "$here/Handoff.antt" src/
grep -qx 'pub mod Handoff' src/Lib.antt || echo 'pub mod Handoff' >> src/Lib.antt
nice -n 19 timeout 90 "$antt" check -j 2 --process-memory 4GiB src
