#!/usr/bin/env bash
# All generated projects and Bazel inputs go into a new scratch tree.
set -euo pipefail
: "${EVAL_WORK:?Set EVAL_WORK to a scratch folder}"
mkdir -p "$EVAL_WORK"
EVAL_WORK=$(mktemp -d "$(realpath "$EVAL_WORK")/nested.XXXXXX")
export EVAL_WORK
echo "Scratch $EVAL_WORK"
cd "$(dirname "$0")"
here=$PWD
root=$(git rev-parse --show-toplevel)
main=$(git rev-parse --path-format=absolute --git-common-dir)
export RATTLE=${RATTLE:-$(realpath "$main/../../rattle")}
export ANTT=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
export JULIA=${JULIA:-$HOME/.local/opt/julia-1.14.0-rc1/bin/julia}
export JOBS=1 MELT_MEMORY=8GiB TERM_DIR=$EVAL_WORK
unset STARTS OWN WATCHED TOP PATHS BLOCK_LIMIT SYMBOL_SLOT NATURAL VERDICT METHODS
pin=cf148c7f598e0d1be55e5b7473835673c63d2b7a
p=docs/frontier/rfc02
w=$EVAL_WORK
b=$w/build
d=$b/$p
mkdir -p "$b" "$w/export"
git -C "$root" archive "$pin" "$p"/{one-evaluator,definition,stackless,unknown-inputs} \
  crates/math/nat crates/rattle/{facts,show} tools/bazel bazel MODULE.bazel .bazel{rc,version} BUILD.bazel | tar -x -C "$b"
cp -r ../{melt,melt-proof,melt-rattle} "$d/"
build() {
  (cd "$b" && bazel --batch build --jobs=2 --override_module=rattle="$RATTLE/rattle" "$@")
}

cp program.jl "$w/"
cd "$w"
"$JULIA" -O1 --startup-file=no --threads=1 -C x86-64 "$d/definition/tools/export.jl" \
   --batch program.jl "$w/export" >export.log 2>&1
head -1 export.log
grep -q '2 calls, 0 throws, 0 programs left out' export.log

cd "$d"
METHODS=$(bun "$here/stage.ts" prepare)
export METHODS
bun melt-rattle/prepare.ts
bun "$here/stage.ts" nested
cat "$here/open.rt" >>one-evaluator/prefix/wire/src/lib.rt
cp -r "$here/gate" melt-rattle/
cp "$here/connect.ts" melt-rattle/
checker=$p/melt-proof/checker/bench
build "//$checker"
cd melt-rattle
bun verify.ts "$b/bazel-bin/$checker/bench" --write
bun connect.ts
build "//$p/melt-rattle/calls"
bun examples.ts "$w" "$b/bazel-bin/$p/melt-rattle/calls/calls"

cd "$(dirname "$(cat "$w/path")")/.."
cp "$here/Cases.antt" src/
echo 'pub mod Cases' >>src/Lib.antt
sed -i -E 's/^abbrev (typeof⟨(s|t001|t002)⟩ : Ty)/abbrev pub \1/' src/ProgramImage.antt
"$ANTT" nf -j 2 --process-memory 8GiB --shared --whole src/Cases.antt cases >work/cases
cp "$here/Answers.antt" src/
echo 'pub mod Answers' >>src/Lib.antt
"$ANTT" check -j 1 --process-memory 6GiB src/Answers.antt
cd "$w/melt-proof-julia/last"
cp "$here/Prefix.antt" src/
echo 'pub mod Prefix' >>src/Lib.antt
"$ANTT" check -j 1 --process-memory 6GiB src/Prefix.antt

cd "$d/melt-rattle"
cp "$here/pack.ts" .
bun pack.ts "$here"
build "//$p/melt-rattle/runner"
exe=$b/bazel-bin/$p/melt-rattle/runner/runner
cd "$here"
bun check.ts "$exe"
bun time.ts "$exe"
