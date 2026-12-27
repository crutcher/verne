#!/usr/bin/env bash
# Fills scenarios/ for join.ts. Usage: scenarios.sh DIR
#
# DIR holds four builds of //crates/verne/cli/verne:verne_unproved, copied under these names:
#   lab        the branch rfc02/vbase-lab
#   lab-throw  the same with pull request 2838 merged (rfc02/vbase-lab-throw)
#   lab-ints   the same with pull request 2807 merged (rfc02/vbase-lab-ints)
#   lab-both   both (rfc02/vbase-lab-both)
# methods.tsv comes from rc1, and answers.json keeps rc1's answers between the runs.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
dir=$1
root=$(cd "$here/../../.." && pwd)
sed -n 's/^#@ //p' "$root"/crates/verne/lower/prelude/base/*.jl > "$dir/pins"
"$root/tools/shell/julia_probe.sh" "$here/julia/methods.jl" "$here/calls.tsv" "$root/crates/verne/eval/builtins.tsv" "$dir/pins" > "$dir/methods.tsv"
mkdir -p "$here/scenarios"
while read -r name binary fixes; do
  nice -n 19 bun "$here/source.ts" --lab "$dir/$binary" --methods "$dir/methods.tsv" --answers "$dir/answers.json" \
    ${fixes:+--as "$fixes"} --out "$here/scenarios/$name.tsv" > /dev/null
done <<'LIST'
main lab
where lab where
splat lab splat
ctor lab ctor
ints lab-ints bare
throw lab-throw
all lab-both where,splat,bare,ctor
integers lab-ints where,splat,bare
all-but-where lab-both splat,bare,ctor
all-but-splat lab-both where,bare,ctor
all-but-ctor lab-both where,splat,bare
all-but-ints lab-throw where,splat,ctor
all-but-throw lab-ints where,splat,bare,ctor
LIST
bun "$here/join.ts"
