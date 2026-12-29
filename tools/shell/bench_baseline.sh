#!/usr/bin/env bash
# Records a benchmark program's baseline, or compares a run with it (#1585). The baseline is the
# program's report, kept beside it as PACKAGE/baseline.tsv, with `#` lines first that say when and
# where it was taken: the commit, the date, the machine and its load. `bench`'s reader skips them.
#
#     tools/shell/bench_baseline.sh record crates/math/nat/bench    write the baseline
#     tools/shell/bench_baseline.sh check crates/math/nat/bench     compare a run with it
#
# The program is PACKAGE's `NAME_bench` target, NAME being the crate the package is in (`nat_bench` for
# crates/math/nat/bench). `check` prints `bench`'s comparison. It exits 0 when no benchmark is faster or
# slower, 1 when one is, and 2 when it can't run. A change is only real on a machine as quiet as the
# baseline's (crates/rattle/bench/README.md, "What it measures"), so compare the load lines first.
set -euo pipefail
. "$(dirname "$0")/caller_root.sh"
root=$(caller_root tools/shell/bench_baseline.sh)
usage() { echo "usage: bench_baseline.sh record|check PACKAGE" >&2; exit 2; }
[ $# -eq 2 ] || usage
mode=$1
pkg=${2%/}
[ -f "$root/$pkg/BUILD.bazel" ] || { echo "bench_baseline.sh: $pkg has no BUILD.bazel" >&2; exit 2; }
name=$(basename "$(dirname "$pkg")")_bench
target="//$pkg:$name"
baseline="$root/$pkg/baseline.tsv"
cd "$root"
case "$mode" in
  record)
    out=$(mktemp)
    trap 'rm -f "$out"' EXIT
    bazel run "$target" > "$out"
    {
      echo "# $target, recorded by tools/shell/bench_baseline.sh record $pkg"
      echo "# commit: $(git rev-parse HEAD)$(git diff --quiet HEAD -- || echo ' (with changes)')"
      echo "# date: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
      echo "# machine: $(grep -m1 'model name' /proc/cpuinfo | sed 's/.*: //'), $(nproc) threads, $(uname -sr)"
      echo "# load: $(cut -d' ' -f1-3 /proc/loadavg) (1, 5 and 15 minutes)"
      cat "$out"
    } > "$baseline"
    echo "bench_baseline.sh: wrote $pkg/baseline.tsv" >&2
    ;;
  check)
    [ -f "$baseline" ] || { echo "bench_baseline.sh: no baseline at $pkg/baseline.tsv; record one first" >&2; exit 2; }
    grep '^# \(commit\|load\)' "$baseline" | sed 's/^# /baseline /' >&2
    echo "this run load: $(cut -d' ' -f1-3 /proc/loadavg)" >&2
    err=$(mktemp)
    trap 'rm -f "$err"' EXIT
    bazel run "$target" -- --against "$baseline" > /dev/null 2> "$err" || { cat "$err" >&2; exit 2; }
    grep -v '^(\|^INFO\|^Target\|^  bazel-bin\|^Loading\|^Analyzing' "$err" >&2 || true
    summary=$(grep -E '^[0-9]+ faster, [0-9]+ slower' "$err" || true)
    [ -n "$summary" ] || { echo "bench_baseline.sh: no comparison in the output" >&2; exit 2; }
    [ "$summary" = "0 faster, 0 slower" ] && exit 0
    exit 1
    ;;
  *) usage ;;
esac
