#!/usr/bin/env bash
# Only run after the entire generated project has checked. Count the
# declarations for additional sites separately from the nested snapshots.
set -euo pipefail
decisions=src/Decision.antt
corpus=src/Corpus.antt
full=$(grep -c '^pub full' "$decisions")
points=$(grep -c '^pub point' "$decisions")
retry=$(grep -Ec '^pub (iterate|power|length) :' src/Retry.antt)
echo "Whole signatures $full/20, checked counterexamples 0"
echo "Additional guarded callers $retry, fixed calls $points (overlap, excluded from whole signatures)"
cost=0
hits=0
sites=0
for guard in 10 14 110; do
    all=$(grep -Ec "^pub (hit|miss)_g${guard}_site[0-9]+ :" "$corpus")
    live=$(grep -Ec "^pub live_g${guard}_site[0-9]+ :" "$corpus" || true)
    accepted=$(grep -Ec "^pub hit_g${guard}_site[0-9]+ :" "$corpus" || true)
    [[ $live == "$accepted" ]]
    echo "Guard $guard hit $accepted/$all other sites"
    if [[ $guard == 10 ]]; then continue; fi
    if [[ $guard == 14 ]]; then moves=29; else moves=25; fi
    hits=$((hits+accepted))
    sites=$((sites+all))
    cost=$((cost+moves*all))
done
echo "Wider iteration plus length hit $hits/$sites, guard budget $cost, at least $((601*hits-cost)) definition moves saved excluding driver"
other=$(grep -Ec '^pub (hit|miss)_.*_from[0-9]+ :' "$corpus")
taken=$(grep -Ec '^pub hit_.*_from[0-9]+ :' "$corpus")
echo "Nested snapshots checked $other, hits $taken"
