#!/usr/bin/env bash
# Add the trace command to a scratch copy of the lowerer driver.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
cd "${SOURCE:-$EVAL_WORK/main}"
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
add_crate bigint crates/math/bigint/src/lib.rt
add_crate bigfloat crates/math/bigfloat/src/lib.rt
add_crate numtext crates/util/numtext/src/lib.rt
add_crate unicode crates/util/unicode/src/lib.rt
for crate in semantics lexer syntax ast base types dispatch ir xir eval lower cli; do
    add_crate "$crate" "crates/verne/$crate/src/lib.rt"
done
add_crate testfiles crates/rattle/testfiles/src/lib.rt
add_crate driver tests/driver/src/lib.rt
add_crate driver_outcome tests/driver/outcome/src/lib.rt
mkdir -p "$EVAL_WORK/driver"
sed -e 's/else if op == b"ir" {/else if (op == b"ir") | (op == b"trace") {/' \
    -e 's/put_ir(m, x, &mut t);/if op == b"trace" { trace_program(x, \&mut t); } else { put_ir(m, x, \&mut t); }/' \
    crates/verne/lower/driver/src/main.rt > "$EVAL_WORK/driver/main.rt"
cat "$here/trace.rt" >> "$EVAL_WORK/driver/main.rt"
cat "$here/prelude.rt" >> "$EVAL_WORK/driver/main.rt"
add_crate main "$EVAL_WORK/driver/main.rt"
exec nice -n 19 "$RATTLE/rattle/build/rattle" build -O3 --unproved --threads 1 \
    --crate-name main --output "$EVAL_WORK/lower" --library-crates "$std" "${args[@]}"
