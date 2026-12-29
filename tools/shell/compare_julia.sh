#!/bin/bash
# Runs Julia source files through the reference Julia and through verne, and compares what each writes
# (#794, item 3): the ad-hoc check of a feature before its conformance program is written.
#
#   tools/shell/compare_julia.sh FILE...        same, or a diff, for each file; exits 1 if any differ
#
# Both sides are normalised as the conformance tests normalise them (#1535): by the file's `# compare:`
# header, or its folder's default if it is a conformance program (tests/conformance/compare_defaults.txt),
# applied by tools/typescript/src/compare.ts, which says what each mode does. A file with neither is
# compared as the conformance reports are, `paths frames untraced` (#1544): the file's path written FILE
# (Julia also writes `~` for the home directory), Julia's stack trace reduced to the user's frames, and
# those set aside before the two are compared, since verne writes no trace yet (#1699). A file whose
# header is `# compare: paths frames` is held to Julia's user frames. A `merged`
# file also has its two streams compared through one pipe, in order (#957). Each stream that differs
# byte for byte is then held to Julia's by the library's `agree` (#1634): the float relation for a
# `float` program, and the program's entries in tests/conformance/profile_differences.txt; a `diff` is
# shown only where that fails too. verne is the built binary:
# build `//crates/verne/cli/verne` first (`bazel build`), or the script says so. Julia is the
# reference, with the reference profile's command line, through `tools/shell/julia_probe.sh`.
set -euo pipefail
. "$(dirname "$0")/caller_root.sh"
root=$(caller_root tools/shell/compare_julia.sh)
verne="$root/bazel-bin/$(bun "$root/tools/typescript/src/crate_dirs.ts" cli)/verne/verne"
[ -x "$verne" ] || { echo "error: no $verne: bazel build //$(bun "$root/tools/typescript/src/crate_dirs.ts" cli)/verne" >&2; exit 2; }
[ $# -gt 0 ] || { echo "usage: tools/shell/compare_julia.sh FILE..." >&2; exit 2; }
compare=(bun "$root/tools/typescript/src/compare.ts")
fallback="paths frames untraced"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
differ=0
for file in "$@"; do
  path=$(cd "$(dirname "$file")" && pwd)/$(basename "$file")
  modes=$("${compare[@]}" modes --fallback "$fallback" "$path" | cut -f2)
  normal() { "${compare[@]}" normalize --fallback "$fallback" --as "$path" "$@" "$path"; }
  "$root/tools/shell/julia_probe.sh" "$path" > "$tmp/julia.out" 2> "$tmp/julia.err" || true
  "$verne" "$path" > "$tmp/verne.out" 2> "$tmp/verne.err" || true
  for side in julia verne; do
    for stream in out err; do normal < "$tmp/$side.$stream" > "$tmp/$side.${stream}n"; done
  done
  streams=(out err)
  if [[ " $modes " == *" merged "* ]]; then
    { "$root/tools/shell/julia_probe.sh" "$path" 2>&1 || true; } | normal --merged > "$tmp/julia.bothn"
    { "$verne" "$path" 2>&1 || true; } | normal --merged > "$tmp/verne.bothn"
    streams+=(both)
  fi
  same=yes
  for stream in "${streams[@]}"; do
    cmp -s "$tmp/julia.${stream}n" "$tmp/verne.${stream}n" ||
      "${compare[@]}" agree --fallback "$fallback" "$path" "$tmp/julia.${stream}n" "$tmp/verne.${stream}n" 2> /dev/null ||
      same=no
  done
  if [ $same = yes ]; then
    echo "same: $file ($modes)"
  else
    differ=1
    echo "differ: $file ($modes)"
    for stream in "${streams[@]}"; do
      name=$(case $stream in out) echo stdout ;; err) echo stderr ;; both) echo "both streams" ;; esac)
      diff -u --label "julia $name" --label "verne $name" "$tmp/julia.${stream}n" "$tmp/verne.${stream}n" || true
    done
  fi
done
exit "$differ"
