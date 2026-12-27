#!/usr/bin/env bash
# Build only the IR printer, using the interfaces supplied with the Rattle kit.
set -euo pipefail
cd "$(dirname "$0")/../../../.."
: "${EVAL_WORK:?Set EVAL_WORK to a scratch directory}" "${RATTLE:?Set RATTLE to the Rattle checkout}" "${KIT:?Set KIT to the Rattle kit}"
std=core,os,access,heap,global,alloc,std
args=()
deps=
add_crate() {
    args+=("$1=$2$deps")
    deps="$deps,$1"
}
for crate in ${std//,/ } facts show nat utf8 normalize; do
    add_crate "$crate" "$KIT/lib/$crate.rti"
done
add_crate unicode crates/util/unicode/src/lib.rt
for crate in semantics lexer syntax ast base types dispatch ir xir eval lower cli; do
    add_crate "$crate" "crates/verne/$crate/src/lib.rt"
done
add_crate testfiles crates/rattle/testfiles/src/lib.rt
add_crate driver tests/driver/src/lib.rt
add_crate driver_outcome tests/driver/outcome/src/lib.rt
add_crate main crates/verne/lower/driver/src/main.rt
exec nice -n 19 "$RATTLE/rattle/build/rattle" build -O3 --unproved --threads 1 \
    --crate-name main --output "$EVAL_WORK/lower" --library-crates "$std" "${args[@]}"
