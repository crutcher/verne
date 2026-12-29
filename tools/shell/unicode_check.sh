#!/usr/bin/env bash
# Compares crates/util/unicode's functions with the reference Julia (tools/reference_julia, through
# julia_probe.sh) on every code point from 0 to 0x1fffff, the code points of Julia's `Char`s that aren't
# malformed (#1452). The driver (tests/drivers/unicode) and tools/julia/difftest/unicode.jl each write
# every run of each function's answers, and the two must be the same, byte for byte. A difference names
# the function and the first run that differs. It takes a few seconds once the driver is built.
#
#   tools/shell/unicode_check.sh              build the driver, then compare
#   tools/shell/unicode_check.sh --no-build   compare with the driver already built
set -euo pipefail
. "$(dirname "$0")/caller_root.sh"
root=$(caller_root tools/shell/unicode_check.sh)
cd "$root"
# Every function both sides answer. A table that joins the crate joins this list.
# The case mappings by what they add to each code point (`uppershift`), whose runs are few (#2000).
names=(isprint category isspace isletter isnumeric ispunct isassigned textwidth uppershift lowershift titleshift isuppercase islowercase)
target=//tests/drivers/unicode:unicode_driver
driver=bazel-bin/tests/drivers/unicode/unicode_driver
if [ "${1:-}" != "--no-build" ]; then
  bazel build "$target" > /dev/null 2>&1 || { bazel build "$target"; exit 1; }
fi
requests=$(printf 'runs %s\n' "${names[@]}")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
"$driver" <<< "$requests" > "$work/verne"
tools/shell/julia_probe.sh tools/julia/difftest/unicode.jl <<< "$requests" > "$work/julia"
if cmp -s "$work/verne" "$work/julia"; then
  echo "unicode agrees with Julia $(cat tools/reference_julia) on every code point from 0 to 0x1fffff:" \
    "${names[*]} ($(wc -l < "$work/verne") runs and ends)"
  exit 0
fi
# The function each line belongs to, and the first line that differs.
label() { awk -v names="${names[*]}" 'BEGIN { split(names, n, " "); k = 1 } { print n[k] ": " $0 } $0 == "end" { k++ }' "$1"; }
echo "error: unicode differs from Julia $(cat tools/reference_julia); the first difference (driver <, julia >):" >&2
diff <(label "$work/verne") <(label "$work/julia") | head -8 >&2
exit 1
