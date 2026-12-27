#!/usr/bin/env bash
# Build the file command and the observer from the same archived sources.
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
build_main() {
    # This host is outside the theorem. The proof uses the archived specs.
    "$RATTLE/rattle/build/rattle" build -O3 --unproved --threads 1 \
        --crate-name main --output "$EVAL_WORK/$1" --library-crates "$std" "${args[@]}" "main=$2$deps"
}
for crate in ${std//,/ } facts; do
    add_crate "$crate" "$KIT/lib/$crate.rti"
done
add_crate show crates/rattle/show/src/lib.rt
add_crate nat crates/math/nat/src/lib.rt
add_crate utf8 crates/util/utf8/src/lib.rt
add_crate normalize crates/util/normalize/src/lib.rt
add_crate bigint crates/math/bigint/src/lib.rt
add_crate bigfloat crates/math/bigfloat/src/lib.rt
add_crate numtext crates/util/numtext/src/lib.rt
add_crate unicode crates/util/unicode/src/lib.rt
for crate in semantics lexer syntax ast base types dispatch ir xir; do
    add_crate "$crate" "crates/verne/$crate/src/lib.rt"
done
(
    for crate in eval lower cli; do
        add_crate "$crate" "crates/verne/$crate/src/lib.rt"
    done
    build_main verne crates/verne/cli/verne/src/main.rt
)
# Only visibility changes in these copies. Expose the paused activation
# and the same heap lookup that the vector operation uses.
driver="$EVAL_WORK/driver"
mkdir -p "$driver"
for crate in eval lower cli; do
    mkdir -p "$driver/$crate"
    cp -R "crates/verne/$crate/src/." "$driver/$crate"
    add_crate "$crate" "$driver/$crate/lib.rt"
done
sed -i '/^pub struct Live {/,/^}/s/^    running:/    pub running:/' "$driver/cli/session.rt"
sed -i -e '/^pub struct Inside {/,/^}/s/^    \([a-z]*:\)/    pub \1/' \
    -e 's/^enum Now {/pub enum Now {/' -e 's/^    now: Now,/    pub now: Now,/' "$driver/lower/run.rt"
add_crate testfiles crates/rattle/testfiles/src/lib.rt
add_crate driver tests/driver/src/lib.rt
add_crate driver_outcome tests/driver/outcome/src/lib.rt
sed -e '/} else if op == b"ir" {/i\
        } else if (op == b"session") \&\& (w.len() == 3) {\
            let mut t = Text::new();\
            observe(hex_text(\&line[w[1].0..w[1].1]), hex_text(\&line[w[2].0..w[2].1]), \&mut t);\
            put_hex_bytes(\&mut out, t.bytes());' \
    -e 's/else if op == b"ir" {/else if (op == b"ir") | (op == b"trace") {/' \
    -e 's/put_ir(m, x, &mut t);/if op == b"trace" { trace_program(x, \&mut t); } else { put_ir(m, x, \&mut t); }/' \
    crates/verne/lower/driver/src/main.rt > "$driver/main.rt"
cat "$here"/{trace,prelude,session}.rt >> "$driver/main.rt"
if [[ -f "$driver/eval/arrays.rt" ]]; then
    sed -i 's/^fn parts(/pub fn parts(/' "$driver/eval/arrays.rt"
    cat "$here/parts.rt" >> "$driver/main.rt"
else
    echo 'fn vector_parts(p: &eval::process::Process, fr: &eval::eval_ir::Frame, t: &mut Text) {}' >> "$driver/main.rt"
fi
build_main lower "$driver/main.rt"
