#!/usr/bin/env bash
# Use the kit's prebuilt libraries. Also link the original comparison crates.
set -euo pipefail
cd "$(dirname "$0")"
kit=${KIT:?Set KIT to the Rattle kit}
out=${EVAL_WORK:?Set EVAL_WORK to a scratch directory}
std=core,os,access,heap,global,alloc,std
deps=()
names=""
add_crate() {
    deps+=("$1=$2$names")
    names="$names,$1"
}
for c in ${std//,/ } facts show nat; do add_crate "$c" "$kit/lib/$c.rti"; done
if [[ $1 == one ]]; then
    add_crate arithmetic ../one-evaluator/arithmetic/src/lib.rt
    add_crate one ../one-evaluator/src/lib.rt
    add_crate wire ../one-evaluator/prefix/wire/src/lib.rt
    add_crate prefix ../one-evaluator/prefix/src/lib.rt
    add_crate main one.rt
else
    add_crate plain_rattle ../plain-rattle/src/lib.rt
    add_crate main "$out/main.rt"
fi
exec nice -n 19 "$RATTLE/rattle/build/rattle" build --unproved --threads 1 -O3 \
    --crate-name main --output "$out/$1" --library-crates "$std" "${deps[@]}"
