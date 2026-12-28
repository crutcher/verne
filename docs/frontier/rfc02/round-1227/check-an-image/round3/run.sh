#!/bin/bash
# Rebuild every item of evidence. Use only local, trusted source programs.
set -euo pipefail
cd "$(dirname "$0")/../../../../../.."
source docs/frontier/rfc02/round-1227/check-an-image/env.sh
src=$own/round3
work=$(mktemp -d "$work/share.XXXXXX")
echo "Project in $work"
cold=${1:-}
[[ "$cold" == "" || "$cold" == "--no-cache" ]]
source "$src/stage.sh"
echo 'Expect ordinary sessions with stdout only. Reject diagnostics.'
time source "$src/Reference.sh"
echo 'Expect no world change in the definition. Incomplete traces do not count.'
time source "$src/trace-all.sh"
time source "$src/regenerate.sh"
time source "$src/replace.sh"
echo 'Expect reuse of dispatch queries and method bodies. Require every local representation to agree.'
mapfile -t ids < <(cut -f1 "$work/selected")
[[ ${#ids[@]} == 100 ]]
export STRICT=1
time julia_rc "$src/Check.jl" "$work" "${ids[@]}"
awk -f "$src/stats.awk" "$work"/{selected,counts.tsv,answers.tsv,held.tsv,links.tsv} | tee "$work/summary"
echo 'Expect guarded termination and fresh bytes. Reject any absent ticket, unproved goal or unequal output.'
time source "$src/groups.sh"
echo "Accepted all ${#ids[@]} guarded programs"
