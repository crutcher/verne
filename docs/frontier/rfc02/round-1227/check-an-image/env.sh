# Run from the root of the worktree.
def=$PWD/docs/frontier/rfc02/definition
work=${EVAL_WORK:?set EVAL_WORK to a private scratch directory}
own=$PWD/docs/frontier/rfc02/round-1227/check-an-image
antt=$HOME/.local/share/rattle-toolchains/3237c149/antt
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
julia_rc() {
    timeout 110s nice -n 19 "$HOME/.local/opt/julia-1.14.0-rc1/bin/julia" -O1 --startup-file=no --threads=1 -C x86-64 "$@"
}
check_antt() {
    (cd "$work" && timeout 110s nice -n 19 "$antt" check -j 2 --process-memory 4GiB "$@")
}
narrow=(Main.via:Bool Main.pick:Bool)
wide=("${narrow[@]}" Main.pick:Int64 Base.+:Int64,Int64 Base.abs:Int64 Base.flipsign:Int64,Int64)
